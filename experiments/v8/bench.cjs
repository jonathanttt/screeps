// Drive local Screeps runner + processor on two linked rooms, using game intents for all cross-room actions.
'use strict'
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const crypto = require('node:crypto')
const {ScreepsServer, TerrainMatrix} = require('screeps-server-mockup')
process.chdir(__dirname)
const [id,count='4800',file='plans.json']=process.argv.slice(2)
assert(/^[a-zA-Z0-9-]+$/.test(id))
const entry=JSON.parse(fs.readFileSync(file,'utf8')).find(row=>row.id===id)
assert(entry,'Unknown plan')
const original=process.argv[5]==='original'
const longRun=original||process.argv[5]==='5'
const plan=require('./modules.cjs').expand(entry)
if(longRun){
  assert(['adaptive','flow'].includes(plan.strategy))
  assert(!plan.retireAt,'Use a continuing configuration')
  if(plan.strategy==='flow')assert(!original)
  else if(!original)plan.retireAt=Number(count)+1
}
fs.mkdirSync('../server',{recursive:true})
fs.mkdirSync('results',{recursive:true})
const ticks=Number(count), room='W2N2',neighbor='W1N2'
assert(Number.isSafeInteger(ticks)&&ticks>0&&ticks<=90000)
const work=fs.mkdtempSync(path.resolve('../server',id+'-'))
const server = new ScreepsServer({port: Number(process.env.BENCH_PORT||26650),
    path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
// Use valid mod path for runner/processor and restrict storage to loopback.
process.env.STORAGE_HOST = '127.0.0.1'
const start = server.startProcess.bind(server)
server.startProcess = (name, library, env) => start(name,library,{...env,MODFILE:server.opts.modfile,STORAGE_HOST:'127.0.0.1'})
function fail(error){ console.error(id,work,error);server.stop();process.exit(1) }
server.on('error',fail)
process.on('SIGINT',()=>fail('interrupted'))
process.on('SIGTERM',()=>fail('interrupted'))
const timer=setTimeout(()=>fail('No progress for 120 seconds'),120000)
const C = server.constants
async function run(){

  const modules=require('./modules.cjs')(entry,plan)
  const hash=crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex')
  const w=server.world
  const rooms=[room,neighbor]
  const {coords,controllers}=plan
  await w.reset()
  const {env,pubsub}=server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS)
  const terrain=[]
  assert.equal(C.SOURCE_ENERGY_NEUTRAL_CAPACITY,1500)
  for(const [j,name] of rooms.entries()){
    await w.addRoom(name)
    const t=new TerrainMatrix()
    for(let i=0;i<2500;i++){
      const type=plan.terrain[j][i]
      if(type!=='0')t.set(i%50,Math.floor(i/50),type==='1'?'wall':'swamp')
    }
    await w.addRoomObject(name,'controller',...controllers[j],{level:0})
    for(const [x,y] of coords[j]){
      const energy=j?1500:3000
      await w.addRoomObject(name,'source',x,y,{energy,energyCapacity:energy})
    }
    assert.equal(t.serialize(),plan.terrain[j])
    await w.setTerrain(name,t)
    terrain.push(t.serialize())
    const edge=plan.terrain[j].lastIndexOf('0',2448)
    await w.addRoomObject(name,'terminalNode',edge%50,Math.floor(edge/50),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  }
  const bot=await w.addBot({room,x:plan.spawn[0],y:plan.spawn[1],modules,username:'player',cpu:100})
  await env.set(env.keys.MEMORY+bot.id,JSON.stringify({rooms:{}}))
  let errors=0,firstError=null
  await pubsub.subscribe('user:'+bot.id+'/console',raw=>{
    const e=JSON.parse(raw)
    if(e.error){errors++;firstError??=e.error}
  })
  await server.start()
  if(longRun){
    const result=await require('./long.cjs')({server,w,room,neighbor,bot,C,env,timer,ticks,id,hash,plan,getError:()=>firstError})
    fs.writeFileSync('results/'+id+(original?'-long.json':'-rcl5.json'),JSON.stringify(result)+'\n')
    console.log(id,'long',JSON.stringify(result.milestones))
    server.stop()
    process.exit(0)
  }
  const milestones={},checkpoints={},frames=[],csv=[]
  const tracks=[[],[]],segments=new Map()
  const lastAction=new Map(),multi=new Set()
  let switches=0
  function record(id,action){
    if(lastAction.has(id)&&lastAction.get(id)!==action){switches++;multi.add(id)}
    lastAction.set(id,action)
  }
  const seen=new Set(),lastRoom=new Map(),mined=[0,0]
  const exported=new Map(),bodies=[]
  let stats,supplied=0,withdrawn=0,spent=0,remoteSpent=0,build=0,repair=0,upgrades=0,returned=0,trips=0,reserveEvents=0
  const initial=await w.roomObjects(room)
  assert.equal(initial.find(o=>o.type==='spawn').store.energy,300)
  assert.equal(initial.find(o=>o.type==='controller').level,1)
  const total=(items,fn)=>items.reduce((n,o)=>n+(fn(o)||0),0)
  console.log(id,'start',hash,work)
  for(let tick=1;tick<=ticks;tick++){
    await server.tick()
    timer.refresh()
    const [base,east,homeLog,remoteLog]=await Promise.all([
      ...rooms.map(r=>w.roomObjects(r)),...rooms.map(r=>env.hget(env.keys.ROOM_EVENT_LOG,r))
    ])
    const objects=base.concat(east),ctrl=base.find(o=>o.type==='controller'),other=east.find(o=>o.type==='controller')
    const spawn=base.find(o=>o.type==='spawn'),ext=base.filter(o=>o.type==='extension')
    const bankIds=new Set([spawn._id,...ext.map(o=>o._id)])
    const creeps=objects.filter(o=>o.type==='creep'),living=creeps.filter(c=>!c.spawning)
    for(const c of creeps){
      if(!seen.has(c.name)){
        const cost=total(c.body,p=>C.BODYPART_COST[p.type])
        bodies.push([c.name,c.body.map(p=>p.type).join(' '),cost,tick])
        spent+=cost
        if(/^r/.test(c.name))remoteSpent+=cost
        seen.add(c.name)
      }
      if(!c.spawning){
        let trail=segments.get(c.name)
        if(!trail||lastRoom.get(c.name)!==c.room){
          trail=[tick]
          segments.set(c.name,trail)
          tracks[+(c.room===neighbor)].push(trail)
        }
        assert.equal((trail.length-1)/2+trail[0],tick)
        trail.push(c.x,c.y)
      }
      if(c.room===neighbor)milestones.firstCross??=tick
      // A loaded truck can be pushed back across a busy border. Only
      // count cargo acquired since this specific creep last left home.
      if(lastRoom.get(c.name)===room&&c.room===neighbor)exported.set(c.name,c.store.energy||0)
      if(lastRoom.get(c.name)===neighbor&&c.room===room){
        const fresh=Math.max(0,(c.store.energy||0)-(exported.get(c.name)||0))
        if(fresh){returned+=fresh;trips++;milestones.firstReturn??=tick}
      }
      lastRoom.set(c.name,c.room)
    }
    for(const [j,log] of [homeLog,remoteLog].entries())for(const {event,data,objectId} of JSON.parse(log||'[]')){
      if(event===C.EVENT_HARVEST){
        mined[j]+=data.amount
        if(data.amount)record(objectId,'harvest')
        if(j)milestones.remoteStart??=tick
      }
      if(event===C.EVENT_TRANSFER){
        if(bankIds.has(data.targetId))supplied+=data.amount
        if(bankIds.has(objectId))withdrawn+=data.amount
      }
      if(event===C.EVENT_BUILD)build+=data.amount
      if(event===C.EVENT_REPAIR)repair+=data.energySpent
      if(event===C.EVENT_UPGRADE_CONTROLLER){assert.equal(j,0);upgrades+=data.amount;if(data.amount)record(objectId,'upgrade')}
      if(event===C.EVENT_RESERVE_CONTROLLER){assert.equal(j,1);reserveEvents++}
    }
    const reservation=other.reservation?Math.max(0,other.reservation.endTime-(tick+1)):0
    if(reservation){
      assert.equal(String(other.reservation.user),String(bot.id))
      assert(reserveEvents>0&&milestones.rcl3)
      milestones.reserved??=tick
    }
    const roads=objects.filter(o=>o.type==='road').length
    if(roads)milestones.firstRoad??=tick
    if(ext.length)milestones.firstExtension??=tick
    if(ctrl.level>=2)milestones.rcl2??=tick
    if(ctrl.level>=3)milestones.rcl3??=tick
    const bank=spawn.store.energy,stored=total(ext,o=>o.store.energy)
    const carried=total(living,c=>c.store.energy)
    const buried=total(objects.filter(o=>o.type==='tombstone'),o=>o.store?.energy)
    const pile=total(objects.filter(o=>o.type==='energy'),o=>o.energy)
    const harvested=mined[0]+mined[1]
    const passive=bank+stored+spent+withdrawn-supplied-300
    const loss=harvested+withdrawn-supplied-upgrades-carried-pile-buried-build-repair
    assert(passive>=0&&passive<=tick,'Passive energy '+passive+' at '+tick)
    assert(returned<=mined[1],"Returned energy exceeds extraction at "+tick)
    assert(loss>=0,'Energy loss '+loss+' at '+tick)
    assert.equal(upgrades,ctrl.progress+(ctrl.level===1?0:ctrl.level===2?200:45200))
    stats={tick,switches,multiWorkers:multi.size,rcl:ctrl.level,progress:ctrl.progress,upgrades,harvested,homeHarvest:mined[0],remoteHarvest:mined[1],
      returned,trips,build,repair,spent,remoteSpent,bank,stored,carried,buried,pile,passive,loss,roads,
      extensions:ext.length,reservation,reserveEvents,alive:living.length,east:living.filter(c=>c.room===neighbor).length,errors}
    if(firstError)throw Error(firstError)
    if(tick===1)csv.push(Object.keys(stats).join(','))
    csv.push(Object.values(stats).join(','))
    const limit=!!milestones.rcl3 && tick>=2000
    const key=tick===1||tick===1999||tick%500===0||tick===ticks||Object.values(milestones).includes(tick)||limit
    if(key||tick%25===0){
      const data=[base,east].map((all,j)=>({
        sources:coords[j].map(([x,y])=>all.find(o=>o.type==='source'&&o.x===x&&o.y===y).energy),
        dots:all.filter(o=>o.type==='creep'&&!o.spawning).map(c=>[c.name,c.x,c.y,c.store.energy||0]),
        piles:all.filter(o=>o.type==='energy').map(o=>[o.x,o.y,o.energy]),
        structures:all.filter(o=>['road','extension','constructionSite'].includes(o.type)).map(o=>[o.x,o.y,o.type,o.type==='constructionSite'?o.progress:o.store?.energy||0])
      }))
      frames.push({tick,rooms:data})
    }
    if(key){checkpoints[tick]=stats;console.log(id,csv.at(-1))}
    if(tick%100===0){
      fs.writeFileSync(path.join(work,'progress.json'),JSON.stringify({stats,milestones,checkpoints,frame:frames.at(-1)}))
    }
    if(limit)break
  }
  assert.equal(Number(await w.gameTime),stats.tick+1)
  for(const [j,name] of rooms.entries()){
    const totals=await w.roomObjects(name)
    assert.equal(mined[j],total(totals.filter(o=>o.type==='source'),o=>o.invaderHarvested))
  }
  assert.equal(upgrades,(await bot.getData('gcl'))-1)
  for(const name of ['engine_processor','engine_runner','storage']){
    const log=fs.readFileSync(path.join(server.opts.logdir,name+'.log'),'utf8')
    assert.doesNotMatch(log,/Error processing|TypeError|ReferenceError|UnhandledPromise|FATAL ERROR/)
  }
  const result={id,plan,hash,engine:require('screeps').version,processor:require('@screeps/engine/package.json').version,
    rooms,terrain,controllers,coords,bodies,tracks,stats,milestones,firstError,checkpoints,frames}
  fs.writeFileSync('results/'+id+'.csv',csv.join('\n')+'\n')
  fs.writeFileSync('results/'+id+'.json',JSON.stringify(result))
  console.log(id,JSON.stringify({stats,milestones,firstError}))
  server.stop()
  process.exit(0)
}
run().catch(fail)

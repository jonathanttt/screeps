// Drive local Screeps runner + processor on independent copies of the plain fixture.
'use strict'
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const crypto = require('node:crypto')
const {ScreepsServer, TerrainMatrix} = require('screeps-server-mockup')
process.chdir(__dirname)
const [id,count='4400',file='plans.json']=process.argv.slice(2)
assert(/^[a-zA-Z0-9-]+$/.test(id))
const entry=JSON.parse(fs.readFileSync(file,'utf8')).find(row=>row.id===id)
assert(entry,'Unknown plan')
const plan=entry.plan
fs.mkdirSync('../server',{recursive:true})
fs.mkdirSync('results',{recursive:true})
const ticks=Number(count), room='W2N2'
assert(Number.isSafeInteger(ticks)&&ticks>0&&ticks<=50000)
const work=fs.mkdtempSync(path.resolve('../server',id+'-'))
const server = new ScreepsServer({port: Number(process.env.BENCH_PORT||25650),
    path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
// Use valid mod path for runner/processor and restrict storage to loopback.
process.env.STORAGE_HOST = '127.0.0.1'
const start = server.startProcess.bind(server)
server.startProcess = (name, library, env) => start(name,library,{...env,MODFILE:server.opts.modfile,STORAGE_HOST:'127.0.0.1'})
function fail(error){ console.error(id,work,error);server.stop();process.exit(1) }
server.on('error',fail)
process.on('SIGINT',()=>fail('interrupted'))
process.on('SIGTERM',()=>fail('interrupted'))
const timer=setTimeout(()=>fail('No progress for 30 seconds'),30000)
const C = server.constants
async function run(){

  const modules=require('./modules.cjs')(entry)
  const hash=crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex')
  const w=server.world,t=new TerrainMatrix()
  await w.reset()
  const {env,pubsub}=server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS) // clear the template's default W0N0
  await w.addRoom(room)
  // Enclose all four edges to keep pathfinding inside the single room.
  for(let i=0;i<50;i++)t.set(i,0,'wall').set(i,49,'wall').set(0,i,'wall').set(49,i,'wall')
  const sources=[[17,21],[35,18]]
  const controller=[25,34]
  t.set(...controller,'wall')
  await w.addRoomObject(room,'controller',...controller,{level:0})
  for(const [x,y] of sources){
    t.set(x,y,'wall')
    await w.addRoomObject(room,'source',x,y,{energy:3000,energyCapacity:3000})
  }
  await w.setTerrain(room,t)
  // Pre-place a healthy node. The standalone driver lacks the node respawn helper.
  await w.addRoomObject(room,'terminalNode',40,40,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  const bot=await w.addBot({room,x:25,y:25,modules,username:'player',cpu:100})
  const memory={rooms:{}}
  await env.set(env.keys.MEMORY+bot.id,JSON.stringify(memory))
  let errors=0, firstError=null
  await pubsub.subscribe('user:'+bot.id+'/console',raw=>{
    const e=JSON.parse(raw)
    if(e.error){errors++; firstError??=e.error}
  })
  await server.start()

  const seen=new Set(),milestones={},checkpoints={},frames=[]
  let withdrawn=0,build=0,repair=0,into=0,out=0
  let mined=[0,0],upgrades=0,supplied=0,delivered=0,prior={},spent=0
  let stats, lastUpgrade=0, lastHarvest=0
  const csv=[]
  const initial=await w.roomObjects(room)
  assert.equal(initial.find(o=>o.type==='spawn').store.energy,300)
  assert.equal(initial.find(o=>o.type==='controller').level,1)
  const expected={m:[C.WORK,C.WORK,C.CARRY,C.MOVE],c:[C.CARRY,C.CARRY,C.CARRY,C.MOVE,C.MOVE,C.MOVE],u:[C.WORK,C.WORK,C.CARRY,C.MOVE]}
  const helperLoad=new Map(),names=new Map()
  let hungry=0,vacant=0,assistTrips=0,assistEnergy=0,assistBank=0,assistTaken=0
  assert.deepEqual([C.ENERGY_REGEN_TIME,C.SOURCE_ENERGY_CAPACITY,C.SPAWN_ENERGY_CAPACITY,C.UPGRADE_CONTROLLER_POWER,C.CONTROLLER_LEVELS[1],C.CONTROLLER_LEVELS[2]],[300,3000,300,1,200,45000])
  const limit=[0,plan.leadM?6:3,plan.leadM?6:3,(plan.extraC?5:4)*(plan.leadC?2:1),plan.upgraders*(plan.leadU?2:1)]
  console.log(id,'start',require('screeps').version,hash,work)
  for(let tick=1;tick<=ticks;tick++){
    await server.tick()
    const [objects,events,mem]=await Promise.all([w.roomObjects(room),env.hget(env.keys.ROOM_EVENT_LOG,room),
      plan.routeGap ? env.get(env.keys.MEMORY+bot.id) : null])
    const reroutes=mem ? (JSON.parse(mem).reroutes || 0) : 0
    const ctrl=objects.find(o=>o.type==='controller')
    const spawn=objects.find(o=>o.type==='spawn')
    const src=objects.filter(o=>o.type==='source').sort((a,b)=>a.x-b.x)
    const containers=objects.filter(o=>o.type==='container')
    const creeps=objects.filter(o=>o.type==='creep')
    const living=creeps.filter(c=>!c.spawning)
    for(const c of creeps)if(!seen.has(c.name)){
      names.set(c._id,c.name)
      let body=expected[c.name[0]]
      if(c.name.startsWith('u0-') && c.body.length===3 && (tick<1200?plan.smallFirst:plan.smallSecond))body=[C.WORK,C.CARRY,C.MOVE]
      if(tick===1 && plan.dropStart)body=[C.WORK,C.WORK,C.MOVE]
      if(c.name.startsWith('m0-') && tick===1 && plan.lightMiner)body=[C.WORK,C.CARRY,C.MOVE]
      if(c.name[0]==='c' && (plan.lightTruck || plan.extraC) && c.body.length===4)body=[C.CARRY,C.CARRY,C.MOVE,C.MOVE]
      if(c.name[0]==='c' && plan.tiny && c.body.length===2)body=[C.CARRY,C.MOVE]
      assert.deepEqual(c.body.map(p=>p.type).sort(),body.slice().sort())
      for(const part of c.body)spent+=C.BODYPART_COST[part.type]
      seen.add(c.name)
    }
    for(const {event,data,objectId} of JSON.parse(events||'[]')){
      if(event===C.EVENT_TRANSFER){
        const giver=names.get(objectId)||'',recipient=names.get(data.targetId)||''
        if(giver.startsWith('m')&&recipient.startsWith('u')){
          const held=helperLoad.get(data.targetId)||0
          if(!held)assistTrips++
          assistTaken+=data.amount
          helperLoad.set(data.targetId,held+data.amount)
        }else if(helperLoad.get(objectId)&&(recipient.startsWith('u')||data.targetId===spawn._id)){
          const n=Math.min(helperLoad.get(objectId),data.amount)
          helperLoad.set(objectId,helperLoad.get(objectId)-n)
          assistEnergy+=n
          if(data.targetId===spawn._id)assistBank+=n
        }
      }
      if(event===C.EVENT_BUILD)build+=data.amount
      if(event===C.EVENT_REPAIR)repair+=data.energySpent
      if(event===C.EVENT_TRANSFER && containers.some(o=>o._id===data.targetId))into+=data.amount
      if(event===C.EVENT_TRANSFER && containers.some(o=>o._id===objectId))out+=data.amount
      if(event===C.EVENT_HARVEST){
        const i=src.findIndex(s=>s._id===data.targetId)
        assert(i>=0);mined[i]+=data.amount;lastHarvest=tick;milestones.firstHarvest??=tick
      }
      if(event===C.EVENT_UPGRADE_CONTROLLER){upgrades+=data.amount;lastUpgrade=tick}
      if(event===C.EVENT_TRANSFER && data.targetId===spawn._id)supplied+=data.amount
      if(event===C.EVENT_TRANSFER && objectId===spawn._id)withdrawn+=data.amount
    }
    for(const c of living)if(/^[ch]/.test(c.name)){
      // Net carrier and harvester cargo released while alive. No miner or upgrader uses this name prefix.
      const diff=(prior[c.name]||0)-(c.store.energy||0)
      if(diff>0){delivered+=diff;milestones.firstDelivery??=tick}
      prior[c.name]=c.store.energy||0
    }
    if(tick<plan.buildAt)assert.equal(build,0)
    assert(containers.length<=plan.containers)
    if(ctrl.level>=2)milestones.rcl2??=tick
    if(ctrl.level>=3)milestones.rcl3??=tick
    const num=prefix=>living.filter(c=>c.name.startsWith(prefix)).length
    const near=num('m0'),far=num('m1'),miners=num('m'),carriers=num('c'),upgraders=num('u')
    assert(near+far===miners && [num('h'),near,far,carriers,upgraders].every((n,j)=>n<=limit[j]))
    const ground=objects.filter(o=>o.type==='energy')
    const pile=ground.reduce((s,p)=>s+p.energy,0)
    const buffer=ground.filter(p=>Math.max(Math.abs(p.x-spawn.x),Math.abs(p.y-spawn.y))<=1).reduce((s,p)=>s+p.energy,0)
    const harvested=mined[0]+mined[1],alive=living.length
    const present=src.map(s=>living.filter(c=>c.name.startsWith('m')&&Math.max(Math.abs(c.x-s.x),Math.abs(c.y-s.y))<=1).length)
    stats={tick,harvested,upgrades,rcl:ctrl.level,progress:ctrl.progress,alive,miners,carriers,upgraders,harvesters:num('h'),nearHarvest:mined[0],farHarvest:mined[1],delivered,supplied,bank:spawn.store.energy,buffer,near,far,nearPresent:present[0],farPresent:present[1],pile,spawnOrders:seen.size,errors}
    const carried=living.reduce((n,c)=>n+(c.store.energy||0),0)
    const buried=objects.filter(o=>o.type==='tombstone').reduce((n,o)=>n+(o.store?.energy||0),0)
    const passive=stats.bank+spent-supplied+withdrawn-300
    const stored=containers.reduce((s,c)=>s+(c.store.energy||0),0)
    if (containers.length)milestones.container??=tick
    const loss=harvested+withdrawn-supplied-upgrades-carried-pile-buried-build-repair-stored
    Object.assign(stats,{build,repair,stored,containers:containers.length,into,out})
    // Tick-end observations. The hungry count is a proxy for missed work on the next tick.
    hungry+=living.filter(c=>c.name[0]==='u' && !c.store.energy && Math.max(Math.abs(c.x-ctrl.x),Math.abs(c.y-ctrl.y))<=3).length
    if(tick>=600)vacant+=present.reduce((sum,n)=>sum+Math.max(0,3-n),0)
    Object.assign(stats,{withdrawn,hungry,vacant,born:seen.size,assistTrips,assistEnergy,assistTaken,assistBank,reroutes})
    if(tick<=2000)assert(harvested<=42000&&upgrades<=44300-spent)
    assert(passive>=0 && passive<=tick)
    assert(loss>=0)
    Object.assign(stats,{spent,passive,carried,buried,loss,piles:ground.length})
    assert.equal(upgrades,ctrl.progress+(ctrl.level===1?0:ctrl.level===2?200:45200))
    if(tick===1)csv.push(Object.keys(stats).join(','))
    csv.push(Object.values(stats).join(','))
    const key=tick===milestones.container||tick===600||tick===1999||tick===2999||tick===3000||tick===plan.buildAt||tick===1||tick%500===0||tick===ticks||tick===milestones.rcl2||tick===milestones.rcl3
    if(key || tick%20===0 || (tick>=1470 && tick<=2100 && tick%10===0))frames.push({tick,containers:containers.map(c=>[c.x,c.y,c.store.energy]),dots:living.map(c=>[c.name,c.x,c.y,c.store.energy]),piles:ground.map(p=>[p.x,p.y,p.energy]),sources:src.map(s=>s.energy)})
    if(key){checkpoints[tick]=stats;console.log(id,csv.at(-1))}
    if(tick%100===0) {
      timer.refresh()
      fs.writeFileSync(path.join(work,'progress.json'),JSON.stringify({stats,milestones,checkpoints,frame:frames.at(-1)}))
    }
    if(firstError)throw Error(firstError)
    if(ctrl.level>=3)break
  }
  assert.equal(Number(await w.gameTime),stats.tick+1)
  const totals=await w.roomObjects(room)
  assert.equal(stats.harvested,totals.filter(o=>o.type==='source').reduce((n,o)=>n+(o.invaderHarvested||0),0))
  assert.equal(stats.build,stats.containers*5000+totals.filter(o=>o.type==='constructionSite').reduce((n,o)=>n+o.progress,0))
  assert.equal(upgrades, (await bot.getData('gcl'))-1)
  for(const name of ['engine_processor','engine_runner','storage']){
    const log=fs.readFileSync(path.join(server.opts.logdir,name+'.log'),'utf8')
    assert.doesNotMatch(log,/Error processing|TypeError|ReferenceError|UnhandledPromise|FATAL ERROR/)
  }

  const result={id,plan,hash,engine:require('screeps').version,processor:require('@screeps/engine/package.json').version,memory,room,terrain:t.serialize(),controller,sources,stats,milestones,lastHarvest,lastUpgrade,firstError,checkpoints,frames}
  fs.writeFileSync('results/'+id+'.csv',csv.join('\n')+'\n')
  fs.writeFileSync('results/'+id+'.json',JSON.stringify(result))
  console.log(id,JSON.stringify({stats,milestones,lastHarvest,lastUpgrade,firstError}))
  server.stop()
  process.exit(0)
}
run().catch(fail)

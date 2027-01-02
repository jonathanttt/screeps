'use strict'
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
// V21.I runner adapted for streaming 70k replays. Same official engine, seats and ledgers.
function startMatch({guest,measure=false,workers=2,codeCache=false,cacheLog,dir=__dirname,match=require('./match.cjs').match,observe,afterTick}={}){
if (!process.execArgv.includes('--no-node-snapshot')) {
  const job=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',require.main.filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
  if(job.error) throw job.error
  process.exit(job.status ?? 1)
}
const [rotation,limit,port,map]=process.argv.slice(2,6).map(Number), variant=process.argv[6]
assert(Number.isSafeInteger(limit)&&limit>0&&limit<=70000&&Number.isInteger(port)&&port>=39000&&port<=41000)
const {world,players,modules,candidate,pressure,sites,remoteHash,targets}=match(map,rotation,variant,limit)
if(process.argv[7])assert.equal(process.argv[7],players[candidate].hash,'candidate changed after scheduling')
const {seed,rooms,terrain,coords,controllers}=world
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const engine=require('../../economy/tri/engine.cjs')
const scratch=path.join(dir,'scratch'),results=path.join(dir,'results')
for(const dir of [scratch,results])fs.mkdirSync(dir,{recursive:true})
const work=fs.mkdtempSync(path.join(scratch,rotation+'-'))
const file=path.join(results,[variant,seed,rotation,limit].join('-')+'.json.gz')
if(fs.existsSync(file))process.exit(0)
const lock=file+'.lock'
try{fs.writeFileSync(lock,String(process.pid),{flag:'wx'})}catch(e){
  if(e.code!=='EEXIST')throw e
  process.exit(0)
}
process.on('exit',()=>{try{fs.unlinkSync(lock)}catch{}})
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({port,path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
if(codeCache){
  assert.equal(players.length,4)
  server.leagueCache=true
  server.leagueCacheLog=cacheLog
}
const start=server.startProcess.bind(server)
const mod=path.join(work,'shard.cjs'),runner=path.join(work,'runner.json')
fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
assert(workers===1||workers===2)
engine.accelerated(server,(name,lib,env)=>start(name,lib,name==='engine_runner'?{...env,MODFILE:runner}:env),workers)
const C=server.constants, w=server.world
assert([3,4].includes(players.length)||players.length===2&&guest&&guest.seat===1-candidate)
const pairIds=players.length===2?[[0,1]]:players.length===3?[[0,1],[1,2],[0,2]]:[[0,1],[1,2],[0,2],[0,3],[1,3],[2,3]]
const pairs=pairIds.map(([a,b])=>({a,b,first:null,roomTicks:0,nearTicks:0,mineTicks:0,sameTicks:0,rooms:{}}))
const frames=[],assigned=new Set(),used=new Set()
let prevTarget
const active=new Map()
const result={seed,rotation,limit,engine:require('@screeps/engine/package.json').version,rooms,terrain,controllers,coords,players,pairs,frames}
if(codeCache)result.fixedCodeCache=true
Object.assign(result,{map:'open',sites,variant,pressure,remoteHash})
const sink=require('./record.cjs').recorder(file,scratch,result)
assert.equal(result.engine,'4.4.3')
const rival=players.findIndex(p=>p.version==='V18.C')
const count=result.decisions={flexTicks:0,protectedTicks:0,blockedCars:0,fundDenied:0,conflicts:0,riskWork:0,riskReturn:0,riskEvacuate:0}
const wake=require('../league/engine/resume.cjs').detector()
setInterval(wake.pulse,10000).unref()
function stop(e){
  if(e)console.error(e.stack||e)
  server.stop()
  process.exit(e?wake.code(e):0)
}
server.on('error',stop)
let progress=0,last=0
setInterval(()=>{if(progress===last)stop(Error('Engine stalled'));last=progress},120000).unref()
async function run(){
  await w.reset()
  const {env,pubsub}=server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS)
  for(const [j,room] of rooms.entries()){
    await w.addRoom(room)
    const t=new TerrainMatrix()
    for(let k=0;k<2500;k++)if(terrain[j][k]!=='0')t.set(k%50,Math.floor(k/50),terrain[j][k]==='1'?'wall':'swamp')
    assert.equal(t.serialize(),terrain[j])
    await w.setTerrain(room,t)
    const energy=players.some(p=>p.room===j)?3000:1500
    for(const [x,y] of coords[j])await w.addRoomObject(room,'source',x,y,{energy,energyCapacity:energy})
    await w.addRoomObject(room,'controller',...controllers[j],{level:0})
    const k=terrain[j].lastIndexOf('0',2448)
    if(guest)await guest.setup(w,world,j)
    await w.addRoomObject(room,'terminalNode',k%50,Math.floor(k/50),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  }
  const bots=[],keys=[]
  let error
  for(const [i,p] of players.entries()){
    const [x,y]=p.spawn
    const bot=await w.addBot({username:['West','East','North','South'][i],room:rooms[p.room],x,y,modules:modules[i],cpu:300})
    bots.push(bot)
    keys[i]=env.keys.MEMORY+bot.id
    // A fresh room may have no flags. Use the same empty containers for
    // both entrants in a pinned public-opponent calibration.
    await env.set(keys[i],JSON.stringify(guest?.initialMemory||{rooms:{}}))
    await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(guest?.seat===i&&guest.fault(msg))error=p.version+' logged a runtime failure';else if(msg.error)error=p.version+' '+msg.error})
  }
  assert.equal(new Set(bots.map(b=>b.id)).size,players.length)
  const meters=measure?bots.map(b=>require('./meter.cjs').meter(pubsub,b.id)):null
  const owner=o=>bots.findIndex(b=>String(o.user)===String(b.id))
  const ledger=require("../g/ledger.cjs").create(rooms,players,owner,C)
  const observer=require('../i/account.cjs').create(rooms,players,candidate,owner,C)
  result.switches=[]
  const tracker=require('../d/flow.cjs').create(rooms,players,owner,C)
  const budget=require('../e/cost.cjs').create(rooms,players,owner,C)
  const seen=new Map(),track=new Map(),homes=players.map(p=>p.room)
  const fmt=()=>players.map(p=>[p.version,p.stats.rcl,p.stats.upgrades,p.stats.remoteHarvest,p.stats.returned,p.stats.mode])
  await server.start()
  const clock=Date.now()
  for(let tick=1;tick<=limit;tick++){
    await server.tick()
    progress=tick
    if(error)throw Error(error)
    if(guest&&(tick<=2||tick%250===0||tick===limit)){
      const text=fs.readFileSync(path.join(work,'logs','engine_processor.log'),'utf8')
      assert(!text.includes('Error processing room'),'engine failed to process a room')
    }
    let choice=null,retreat=null
    const shot=tick===1||tick%50===0||tick===limit
    const [[all,logs],...mem]=await Promise.all([engine.snapshot(server.common.storage,rooms,tick<=3||tick%2000===0),
      ...keys.map(k=>env.get(k).then(JSON.parse))])
    // Public opponents need no team-specific Memory schema. Redact the
    // observer copy only. Nothing is written back to the sandbox.
    if(guest)mem[guest.seat]={}
    const switchH=mem[candidate]?.v21h
    const switchI=mem[candidate]?.v21i
    assert(Array.isArray(switchI?.orders),'missing strategy I order ledger T'+tick)
    assert(['F','E'].includes(switchH?.phase),JSON.stringify(mem[candidate]?.v13eStatus?.error)||'missing phase at '+tick)
    if(result.switches.at(-1)?.phase!==switchH.phase)result.switches.push({...switchH,tick})
    if(meters&&tick===limit)result.performance=meters.map(m=>m.report(limit))
    if(observe)observe({tick,result,switchI,candidate,mem,all,owner,logs,C})
    if(afterTick&&await afterTick({tick,mem,all,owner,env,work,keys}))return stop()
    observer.step(tick,all,logs,mem)
    ledger.step(tick,all,logs,mem)
    tracker.step(tick,all,logs)
    budget.step(tick,all,logs,mem)
    const {flex,supply,economy,risk,budget:bid}=mem[candidate].v13eStatus
    if(flex?.work)count.flexTicks++
    if(supply?.protected)count.protectedTicks++
    if(bid?.blocked)count.blockedCars++
    if(bid?.conflict)count.conflicts++
    if(economy?.fund===false)count.fundDenied++
    count.riskWork+=risk?.work||0;count.riskReturn+=risk?.returning||0;count.riskEvacuate+=risk?.evacuate||0
    const controls=rooms.map(r=>all.find(o=>o.room===r&&o.type==='controller'))
    const holders=controls.map(o=>o.reservation?owner(o.reservation):-1)
    const live=players.map(()=>[]),mined=players.map(()=>new Map()),creeps=[]
    function mark(i,event){players[i].milestones[event]??=tick}
    for(const [i,p] of players.entries()){
      const s=p.stats,ctrl=controls[p.room]
      assert.equal(owner(ctrl),i)
      s.rcl=ctrl.level;s.progress=ctrl.progress||0
      s.bank=all.reduce((n,o)=>n+(o.room===rooms[p.room]&&(o.type==='spawn'||o.type==='extension')&&owner(o)===i?o.store.energy||0:0),0)
      s.alive=0;s.outside=0
      if(s.rcl>1)mark(i,'rcl'+s.rcl)
      if(p.version!=='V10'&&i!==guest?.seat){
        const st=mem[i]?.v13eStatus
        if(!st?.ok||st.version!==p.build)throw Error(p.version+' T'+tick+' '+JSON.stringify(st?.error||st))
        if(i===candidate){
          choice=st.remote?.choice||{target:st.remote?.target||null,reason:'baseline'}
          const target=choice.target
          if(target&&prevTarget&&target!==prevTarget){s.switches++;mark(i,'switch')}
          if(target)prevTarget=target
          s.delivered=mem[i].v13e?.outposts?.delivered||0
          retreat=st.retreat||null
          if(retreat?.started){s.retreats+=retreat.started;mark(i,'retreat')}
          if(retreat?.active&&retreat.working){s.partial++;mark(i,'partial')}
        }
        s.mode=st.decision?.mode||st.wartime?.phase||null
      }
    }
    active.clear()
    for(const o of all){
      if(o.type==='tower')seen.set(o._id,owner(o))
      if(o.type!=='creep')continue
      const i=owner(o),j=rooms.indexOf(o.room),s=players[i].stats
      seen.set(o._id,i)
      if(o.spawning)continue
      s.alive++
      const energy=o.store.energy||0,prev=track.get(o._id)
      let outbound=prev?.outbound||0
      if(j!==homes[i]){
        mark(i,'cross');s.outside++
        if(prev?.j===homes[i])outbound=energy
      }else if(prev&&prev.j!==j&&energy>outbound){mark(i,'firstReturn');s.returned+=energy-outbound}
      track.set(o._id,{j,outbound})
      live[i].push({j,x:o.x,y:o.y})
      const m=mem[i]?.creeps?.[o.name],duty=m?.cDuty
      if(i===candidate&&duty&&j===homes[i]&&!['unload','evacuate','park'].includes(duty)){
        assigned.add(o._id);active.set(o._id,duty)
        s.reassigned=assigned.size;mark(i,'reassign')
      }
      if(shot)creeps.push([i,j,o.x,o.y,i===guest?.seat?'guest':m?.role||'?',energy,duty||null,...(['I0','I1'].includes(variant)?[]:[m?.v21i||null])])
    }

    for(const [j,raw] of logs.entries())for(const {event,objectId,data} of JSON.parse(raw||'[]')){
      const i=seen.get(objectId)
      if(event===C.EVENT_ATTACK){
        const target=seen.get(data.targetId)
        if(target!=null){players[target].stats.hitsTaken++;mark(target,'hit')}
      }
      if(i==null)continue
      const s=players[i].stats
      if(i===candidate&&j===homes[i]&&active.has(objectId)&&
          [C.EVENT_HARVEST,C.EVENT_TRANSFER,C.EVENT_UPGRADE_CONTROLLER].includes(event)){
        used.add(objectId);s.reused=used.size;mark(i,'reuse')
        if(event===C.EVENT_HARVEST)s.reharvest+=data.amount
        if(event===C.EVENT_UPGRADE_CONTROLLER)s.reupgrade+=data.amount
      }
      if(event===C.EVENT_UPGRADE_CONTROLLER){s.upgrades+=data.amount;mark(i,'upgrade')}
      if(event===C.EVENT_HARVEST&&data.amount>0){
        s.harvest+=data.amount
        if(j!==homes[i]){
          s.rooms[rooms[j]]=(s.rooms[rooms[j]]||0)+data.amount
          mark(i,'remote');s.remoteHarvest+=data.amount
          mined[i].set(data.targetId,j)
        }
      }
      if(event===C.EVENT_ATTACK||event===C.EVENT_ATTACK_CONTROLLER){s.attacks++;mark(i,'attack')}
      if(event===C.EVENT_RESERVE_CONTROLLER){s.reserve++;mark(i,'reserve')}
    }
    if(pressure)result.duel={targets,orders:mem[rival].duel?.orders||[]}
    for(const pair of pairs){
      const {a,b}=pair
      let near=false
      const overlap=new Set()
      for(const x of live[a])for(const y of live[b])if(x.j===y.j){
        overlap.add(x.j)
        if(Math.max(Math.abs(x.x-y.x),Math.abs(x.y-y.y))<=3)near=true
      }
      if(overlap.size){
        pair.first??=tick
        pair.roomTicks++
        for(const j of overlap)pair.rooms[j]=(pair.rooms[j]||0)+1
      }
      if(near)pair.nearTicks++
      if([...mined[a].values()].some(j=>[...mined[b].values()].includes(j)))pair.mineTicks++
      if([...mined[a].keys()].some(k=>mined[b].has(k)))pair.sameTicks++
    }
    const q=players[candidate],reason=choice?.reason
    if(retreat?.started||retreat?.resumed||choice?.switched||Object.values(q.milestones).includes(tick)){
      ;(result.events??=[]).push({tick,target:choice?.target,reason,retreat})
    }
    if(shot){
      const structures=all.filter(o=>['road','extension','tower','storage','container','constructionSite'].includes(o.type))
        .map(o=>[rooms.indexOf(o.room),o.x,o.y,o.type,owner(o)])
      const home={flex:flex||null,supply:supply?{risk:supply.risk,priority:supply.priority,loss:supply.loss}:null,fund:economy?.fund,gain:economy?.gain}
      sink.frame({tick,v22:mem[candidate].v22||null,switchH,switchI,account:observer.snapshot(),ledger:ledger.snapshot(),risk:risk||null,budget:bid||null,home,cost:budget.snapshot(),flow:tracker.snapshot(),fleetD:mem[candidate]?.v13eStatus?.remote?.fleetD||[],choice,retreat,scores:players.map(p=>({...p.stats,rooms:{...p.stats.rooms}})),creeps,structures,holders})
    }
    // The engine barrier and every required 50-tick frame stay intact.
    // Defer optional preview compression when RAM is tight. Short selection
    // trials only use their verified final result, never a partial preview.
    if(tick<limit&&(tick===500||tick===1000||tick%5000===0)&&
      !variant.startsWith('Pool')&&require('node:os').freemem()>=1.5*1024**3)await sink.save()
    if(tick===1||tick%500===0||tick===limit)console.log(JSON.stringify({rotation,tick,phase:switchH.phase,orders:switchI.orders.length,action:switchI.reason,tps:+(1000*tick/(Date.now()-clock)).toFixed(1),stats:fmt(),contacts:pairs.map(p=>p.roomTicks)}))
  }
  for(const [i,p] of players.entries()){
    if(limit>=500)assert(p.stats.harvest>0,p.version+' stalled')
    assert.equal((await bots[i].getData('gcl'))-1,p.stats.upgrades)
  }
  result.account=observer.snapshot()
  result.orders=frames.at(-1).switchI.orders
  result.ledger=ledger.snapshot()
  result.flow=tracker.snapshot()
  result.cost=budget.snapshot()
  await sink.save(true)
  console.log(file)
  stop()
}
run().catch(stop)
}
module.exports={startMatch}
if(require.main===module)startMatch({observe:require(process.argv[6]==='O'?'../o/run.cjs':'../p/run.cjs').observe})

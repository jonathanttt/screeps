// Run one isolated colony per process. Optional experiments change the in-memory copy only.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const crypto = require('node:crypto')
const {baseline,loadModules}=require('./modules.cjs')
const {ScreepsServer, TerrainMatrix} = require('screeps-server-mockup')
const [version, scenario, duration, destination, allocation] = process.argv.slice(2)
const experiment = allocation && require('./mining.cjs')
if(experiment)assert(version==='v1' && scenario==='plain' && experiment.names.includes(allocation))
const ticks = Number(duration)
assert(['original','v1','logfix'].includes(version) && ['cold','plain','ridge'].includes(scenario))
assert(Number.isSafeInteger(ticks) && ticks > 0)
const id = scenario + '-' + (allocation || version), room = 'W2N2'
const root = path.resolve(destination)
fs.mkdirSync(root,{recursive:true})
const work = fs.mkdtempSync(path.resolve('server', id+'-'))
const server = new ScreepsServer({port: experiment ? 25210 + experiment.names.indexOf(allocation) : 25200 + ['cold','plain','ridge'].indexOf(scenario)*3 + ['original','v1','logfix'].indexOf(version),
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
  const modules=loadModules(version)
  const monitor=experiment && experiment.prepare(modules,allocation)
  const hash=crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex')
  const w=server.world,t=new TerrainMatrix()
  await w.reset()
  const {env,pubsub}=server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS) // clear the template's default W0N0
  await w.addRoom(room)
  // Enclose all four edges to keep pathfinding inside the single room.
  for(let i=0;i<50;i++)t.set(i,0,'wall').set(i,49,'wall').set(0,i,'wall').set(49,i,'wall')
  const ridge=scenario==='ridge'
  const sources=ridge?[[17,21],[35,25]]:[[17,21],[35,18]]
  const controller=[25,34]
  if(ridge){
    for(const [x,y] of [[16,20],[16,21],[16,22],[17,20],[17,22],[18,20]])t.set(x,y,'wall')
    for(let y=16;y<32;y++) if(y!==22 && y!==28)t.set(30,y,'wall')
    for(let x=21;x<=25;x++)t.set(x,29,'swamp')
  }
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
  const memory=scenario==='cold'?{}:{rooms:{}}
  await env.set(env.keys.MEMORY+bot.id,JSON.stringify(memory))
  let errors=0, firstError=null, retirements=0
  await pubsub.subscribe('user:'+bot.id+'/console',raw=>{
    const e=JSON.parse(raw)
    if(e.error){errors++; firstError??=e.error}
    retirements+=(e.messages?.log||[]).filter(m=>m.startsWith('Retiring harvester:')).length
  })
  await server.start()
  const frames=[], seen=new Set(), milestones={}
  let harvested=0, upgrades=0, supplied=0, lastHarvest=0, lastUpgrade=0
  const csv=['tick,harvested,upgrades,supplied,rcl,progress,extensions,alive,spawnOrders,retirements,errors']
  let stats
  for(let tick=1;tick<=ticks;tick++){
    await server.tick()
    const [objects,events]=await Promise.all([w.roomObjects(room),env.hget(env.keys.ROOM_EVENT_LOG,room)])
    const ctrl=objects.find(o=>o.type==='controller')
    const buildings=objects.filter(o=>['extension','spawn'].includes(o.type))
    const creeps=objects.filter(o=>o.type==='creep')
    for(const c of creeps)seen.add(c.name)
    const entries=JSON.parse(events||'[]')
    for(const {event,data} of entries){
      if(event===C.EVENT_HARVEST){harvested+=data.amount;lastHarvest=tick;milestones.firstHarvest??=tick}
      if(event===C.EVENT_UPGRADE_CONTROLLER){upgrades+=data.amount;lastUpgrade=tick}
      if(event===C.EVENT_TRANSFER && buildings.some(o=>o._id===data.targetId))supplied+=data.amount
    }
    if(ctrl.level>=2)milestones.rcl2??=tick
    if(buildings.length>1)milestones.extension??=tick
    const alive=creeps.filter(o=>!o.spawning).length
    stats={tick,harvested,upgrades,supplied,rcl:ctrl.level,progress:ctrl.progress,extensions:buildings.length-1,alive,spawnOrders:seen.size,retirements,errors}
    csv.push(Object.values(stats).join(','))
    const snapshot=tick===1 || tick%5===0 || tick===ticks
    const mem=(snapshot||monitor) && JSON.parse(await bot.memory)
    if(monitor)monitor.record(tick,C,objects,mem,entries,sources)
    if(snapshot){
      const dots=creeps.map(c=>[c.x,c.y,mem.creeps?.[c.name]?.role||'?',c.store.energy,Number(c.spawning)])
      const structures=objects.filter(o=>['spawn','extension','container','constructionSite','energy'].includes(o.type))
          .map(o=>[o.x,o.y,o.type,o.store?.energy??o.energy??o.progress??0])
      frames.push({...stats,dots,structures,sources:objects.filter(o=>o.type==='source').map(o=>[o.x,o.y,o.energy])})
    }
    if(tick%100===0) timer.refresh()
    if(tick%500===0)console.log(id, csv.at(-1))
  }
  assert.equal(Number(await w.gameTime),ticks+1)
  const totals=await w.roomObjects(room)
  assert.equal(harvested,totals.filter(o=>o.type==='source').reduce((n,o)=>n+(o.invaderHarvested||0),0))
  assert.equal(upgrades, (await bot.getData('gcl'))-1)
  for(const name of ['engine_processor','engine_runner','storage']){
    const log=fs.readFileSync(path.join(server.opts.logdir,name+'.log'),'utf8')
    assert.doesNotMatch(log,/Error processing|TypeError|ReferenceError|UnhandledPromise|FATAL ERROR/)
  }
  const result={id,version,scenario,baseline,hash,engine:require('screeps').version,memory,room,terrain:t.serialize(),controller,stats,milestones,lastHarvest,lastUpgrade,firstError}
  if(monitor)result.mining=monitor.finish(result,root)
  fs.writeFileSync(path.join(root,id+'.csv'),csv.join('\n')+'\n')
  fs.writeFileSync(path.join(root,id+'.json'),JSON.stringify({...result,frames}))
  console.log(id,JSON.stringify({stats,milestones,lastHarvest,lastUpgrade,firstError}))
  server.stop()
  process.exit(0)
}
run().catch(fail)

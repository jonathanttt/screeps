'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {compile,hash}=require('../lab/base.cjs'),{setup,home,north}=require('../lab/world.cjs')
if(!process.execArgv.includes('--no-node-snapshot')){
  const child=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
  if(child.error)throw child.error
  process.exit(child.status??1)
}
const [variant='BASE',p='38878',scenario='siege']=process.argv.slice(2)
const limit=900,port=Number(p)
const trial=process.argv[5]
const guard=process.argv[6]==='guard'?require('../trials.cjs'):null
const clock=guard?guard.scenarios[trial]:trial?require('./timings.json')[trial]:undefined
const rally=guard&&[...guard.rallyArms,...guard.dispatchArms,'RallyShield'].includes(variant)
if(guard)assert(clock&&(rally||[...guard.arms,...guard.extra,...guard.gateArms,'Range',...guard.trafficArms,'Shield','VRelay'].includes(variant))&&scenario===(trial==='peace'?'peace':'siege'))
else if(trial)assert(clock && ['early','middle','late'].includes(trial))
assert(['block','peace','siege'].includes(scenario))
assert(guard||['BASE','MICRO','LOCAL','TOWER'].includes(variant))
assert(Number.isInteger(port)&&port>1024&&port<=65535&&Number.isInteger(limit)&&limit>=1&&limit<=1500)
const baseline=compile()
const modules=guard?guard.build(variant):variant==='BASE'?baseline.modules:variant==='TOWER'?require('../tower.cjs').apply(baseline.modules):require('./patch.cjs').apply(baseline.modules,variant!=='LOCAL')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const scratch=path.join(__dirname,'scratch'),results=path.join(__dirname,'results')
for(const name of [scratch,results])fs.mkdirSync(name,{recursive:true})
const lock=path.join(scratch,guard?'guard-'+port+'.lock':'pressure.lock')
fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
process.on('exit',()=>fs.rmSync(lock,{force:true}))
const dir=fs.mkdtempSync(path.join(scratch,'room-'))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({port,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
const runner=path.join(dir,'runner.json'),mod=path.join(dir,'shard.cjs')
fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
const start=server.startProcess.bind(server)
require('../../../../economy/tri/engine.cjs').accelerated(server,(name,lib,env)=>start(name,lib,name==='engine_runner'?{...env,MODFILE:runner}:env),1)
const C=server.constants
const summary={local:0,external:0,delivered:0,upgrades:0,spawnCost:0,damage:0,attackDeaths:0,attackCost:0,shots:0,
  towerFill:0,deposits:0,withdrawals:0,emptyTowerTicks:0,minerGapTicks:0,upgradeIdle:0,supplyInterrupted:0,
  blockedTicks:0,firstRemoteAfterClear:null,firstUpgradeAfterRaid:null,firstTowerLoss:null}
const result={engine:require('@screeps/engine/package.json').version,variant,baseline:baseline.manifest.version,
  code:hash(JSON.stringify(modules)),snapshot:85112700,scenario,clock,limit,frames:[],births:[],summary}
let tick=0
const wake=require('../../../league/engine/resume.cjs').detector()
let last=-1
setInterval(()=>{wake.pulse();if(last===tick)stop(Error('Engine stalled'));last=tick},120000).unref()
setInterval(wake.pulse,10000).unref()
const stop=e=>{if(e)console.error('T'+tick,e.stack||e);server.stop();process.exit(e?wake.code(e):0)}
server.on('error',stop)
async function run(){
  const {bot,other,wave,key}=await setup(server,TerrainMatrix,modules,scenario,clock,'north',!!guard)
  const capture=require('./capture.cjs').create(result,C,bot,other)
  const {db,env,pubsub}=server.common.storage
  const meter=guard&&require('../../meter.cjs').meter(pubsub,bot.id)
  if(guard){
    result.baseline=rally?'Rally-recovery':variant==='Scale'||['Restore','Ready','Screen'].includes(variant)?'V22.Scale':'V22'
    result.trial=trial
    result.terrain[1]=result.terrain[1].split('').map((v,k)=>k<50||k%50===0||k%50===49?'1':v).join('')
  }
  const own=o=>o.user===bot.id
  let error
  for(const player of [bot,other])await pubsub.subscribe('user:'+player.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})
  const all=()=>db['rooms.objects'].find({})
  let prev=new Map((await all()).map(o=>[o._id,o]))
  const known=new Set([...prev.values()].filter(o=>o.type==='creep'&&own(o)).map(c=>c._id))
  const unitCost=c=>c.body.reduce((s,p)=>s+C.BODYPART_COST[p.type],0)
  let lastRemote=0,longest=0
  await server.start()
  for(tick=1;tick<=limit;tick++){
    await wave(tick)
    await server.tick()
    if(error)throw Error(error)
    const [objects,raw,...logs]=await Promise.all([all(),env.get(key),...[home,north].map(room=>env.hget(env.keys.ROOM_EVENT_LOG,room))])
    const memory=JSON.parse(raw),status=memory.v13eStatus
    if(!status?.ok||status.tick!==tick)throw Error(status?.error||'missing AI status')
    if(guard)assert(rally?memory.v21h?.phase:memory.v22?.mode)
    const units=objects.filter(o=>own(o)&&o.type==='creep')
    const active=units.filter(c=>!c.spawning)
    const towers=objects.filter(o=>own(o)&&o.type==='tower')
    const storage=objects.find(o=>own(o)&&o.type==='storage')
    const next=new Map(objects.map(o=>[o._id,o]))
    const hurt=new Set()
    let upgrades=0
    for(const [idx,raw] of logs.entries())for(const e of JSON.parse(raw||'[]')){
      const c=prev.get(e.objectId),d=e.data,to=prev.get(d?.targetId)
      if(e.event===C.EVENT_ATTACK&&to&&own(to)){
        summary.damage+=d.damage
        if(to.type==='creep'&&!next.has(to._id))hurt.add(to)
      }
      if(!c||!own(c))continue
      if(e.event===C.EVENT_ATTACK&&c.type==='tower')summary.shots++
      if(e.event===C.EVENT_HARVEST)summary[idx?'external':'local']+=d.amount
      if(e.event===C.EVENT_UPGRADE_CONTROLLER)upgrades+=d.amount
      if(e.event!==C.EVENT_TRANSFER||d.resourceType!==C.RESOURCE_ENERGY)continue
      if(!idx&&c.name?.startsWith('v13e-rc-')){
        summary.delivered+=d.amount
        lastRemote=tick
        if(tick>(clock?.screen??260)+450)summary.firstRemoteAfterClear??=tick
      }
      if(to?.type==='tower')summary.towerFill+=d.amount
      if(to?.type==='storage')summary.deposits+=d.amount
      if(c.type==='storage')summary.withdrawals+=d.amount
    }
    longest=Math.max(longest,tick-lastRemote)
    summary.upgrades+=upgrades
    if(!upgrades)summary.upgradeIdle++
    else if(tick>=(clock?.raid??540))summary.firstUpgradeAfterRaid??=tick
    for(const c of hurt){summary.attackDeaths++;summary.attackCost+=unitCost(c)}
    const role=c=>memory.creeps[c.name]?.role
    for(const c of units)if(!known.has(c._id)){
      known.add(c._id);summary.spawnCost+=unitCost(c)
      result.births.push({tick,role:role(c),field:memory.creeps[c.name]?.field,cost:unitCost(c)})
    }
    const miners=active.filter(c=>role(c)==='m')
    if(miners.length<2)summary.minerGapTicks++
    if(!active.some(c=>role(c)==='c'))summary.supplyInterrupted++
    if(towers.length<2)summary.firstTowerLoss??=tick
    if(towers.some(t=>t.store.energy<10))summary.emptyTowerTicks++
    if(status.remote?.blocked?.includes(north))summary.blockedTicks++
    {
      const stores=towers.map(t=>t.store.energy).sort((a,b)=>a-b)
      const bank=objects.filter(o=>own(o)&&['spawn','extension'].includes(o.type)).reduce((s,o)=>s+o.store.energy,0)
      const frame={tick,towers:stores,bank,stock:storage?.store.energy??0,
        safe:status.defense?.safeMode,phase:status.wartime?.phase,goal:status.defense?.towerTarget||250,
        soldiers:objects.filter(o=>o.type==='creep'&&o.user===other.id&&o.room===home).length,
        live:active.length,miners:miners.length,cars:active.filter(c=>role(c)==='rc').length,
        ...summary}
      if(guard)frame.refill=guard.inspect(status,prev,home,bot.id,memory)
      capture(frame,objects,prev,logs,memory)
      if([259,539,710,limit].includes(tick))console.log(variant,scenario,tick,stores,frame.stock,frame.upgrades,frame.attackDeaths)
    }
    prev=next
  }
  const last=result.frames.at(-1)
  Object.assign(summary,{towers:last.towers.map(t=>t[3]),bank:last.bank,stock:last.stock,live:last.live,longestRemoteGap:longest})
  if(guard){
    result.performance=meter.report(limit,300)
    assert(result.performance.complete)
    const file=guard.dest(variant,trial)
    fs.writeFileSync(file+'.tmp',require('node:zlib').gzipSync(JSON.stringify(result)))
    fs.renameSync(file+'.tmp',file)
    console.log(file,summary)
    return stop()
  }
  const file=path.join(results,variant+(trial?'-'+trial:'')+(scenario==='siege'?'':'-'+scenario)+'.json')
  fs.writeFileSync(file+'.tmp',JSON.stringify(result)+'\n')
  fs.renameSync(file+'.tmp',file)
  fs.writeFileSync(file+'.gz',require('node:zlib').gzipSync(fs.readFileSync(file)))
  console.log(file,summary)
  stop()
}
run().catch(stop)

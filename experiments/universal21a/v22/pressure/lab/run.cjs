'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {compile,hash}=require('./base.cjs'),{setup,home,north}=require('./world.cjs')
if(!process.execArgv.includes('--no-node-snapshot')){
  const child=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
  if(child.error)throw child.error
  process.exit(child.status??1)
}
const [variant='BASE',n='900',p='38870',patch='-',scenario='siege']=process.argv.slice(2)
const limit=Number(n),port=Number(p)
assert(['block','peace','siege'].includes(scenario))
const profile=variant==='PROFILE',load=profile?process.argv[8]:'north'
assert(profile||(['BASE','TEST'].includes(variant)&&((variant==='BASE')===(patch==='-'))))
if(profile)assert((load==='north'?limit===900&&scenario==='siege':(limit===259||load==='freight'&&limit===900)&&scenario==='peace')&&path.dirname(path.resolve(process.argv[7]))===path.join(__dirname,'scratch'))
assert(Number.isInteger(port)&&port>1024&&port<=65535&&Number.isInteger(limit)&&limit>=1&&limit<=1500)
const baseline=compile()
const modules=profile?require('./profile.cjs').bind(patch,baseline.modules,home):variant==='BASE'?baseline.modules:require(path.resolve(__dirname,patch)).apply(baseline.modules,home)
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const scratch=path.join(__dirname,'scratch'),results=path.join(__dirname,'results')
for(const name of [scratch,results])fs.mkdirSync(name,{recursive:true})
const lock=path.join(profile?process.argv[7]:scratch,'pressure.lock')
fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
process.on('exit',()=>fs.rmSync(lock,{force:true}))
const dir=fs.mkdtempSync(path.join(scratch,'room-'))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({port,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
const runner=path.join(dir,'runner.json'),mod=path.join(dir,'shard.cjs')
fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
const times=path.join(dir,'cost.json')
if(profile){
  const fn=require('./profile.cjs').record
  fs.appendFileSync(mod,"\nconst init=module.exports;module.exports=c=>{init(c);if(c.engine)("+fn.toString()+")(c.engine,"+JSON.stringify(times)+","+limit+")}")
}
fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
const start=server.startProcess.bind(server)
require('../../../../economy/tri/engine.cjs').accelerated(server,(name,lib,env)=>start(name,lib,name==='engine_runner'?{...env,MODFILE:runner}:env),1)
const C=server.constants
const summary={local:0,external:0,delivered:0,upgrades:0,spawnCost:0,damage:0,attackDeaths:0,attackCost:0,shots:0,
  towerFill:0,deposits:0,withdrawals:0,emptyTowerTicks:0,minerGapTicks:0,upgradeIdle:0,supplyInterrupted:0,
  blockedTicks:0,firstRemoteAfterClear:null,firstUpgradeAfterRaid:null,firstTowerLoss:null}
const result={engine:require('@screeps/engine/package.json').version,variant,baseline:baseline.manifest.version,
  code:hash(JSON.stringify(modules)),snapshot:85112700,scenario,limit,frames:[],births:[],summary}
let tick=0
const stop=e=>{if(e)console.error('T'+tick,e.stack||e);server.stop();process.exit(e?1:0)}
server.on('error',stop)
async function run(){
  const {bot,other,wave,key}=await setup(server,TerrainMatrix,modules,scenario,undefined,load,profile)
  const {db,env,pubsub}=server.common.storage
  const meter=profile&&require('../../meter.cjs').meter(pubsub,bot.id),loop=[]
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
    const units=objects.filter(o=>own(o)&&o.type==='creep')
    const active=units.filter(c=>!c.spawning)
    if(profile){
      if(patch!=='V18.C6')assert(memory.v22?.mode)
      if(load==='freight'){
        const st=status
        ;(result.offers??=[]).push([tick,st.energy,st.capacity,st.decision?.mode,st.decision?.remote,st.remote?.choice?.reason,st.remote?.fleetD?.[0]?.goal,memory.v21i?.cash?.bid,st.quote?.price,st.budget?.reason,st.spawning])
      }
      loop.push({cpu:status.cpu,memory:raw.length,units:active.length,north:active.filter(c=>c.room===north).length})
    }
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
        if(tick>710)summary.firstRemoteAfterClear??=tick
      }
      if(to?.type==='tower')summary.towerFill+=d.amount
      if(to?.type==='storage')summary.deposits+=d.amount
      if(c.type==='storage')summary.withdrawals+=d.amount
    }
    longest=Math.max(longest,tick-lastRemote)
    summary.upgrades+=upgrades
    if(!upgrades)summary.upgradeIdle++
    else if(tick>=540)summary.firstUpgradeAfterRaid??=tick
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
    if(tick===1||tick%25===0||[259,527,539,710].includes(tick)||tick===limit){
      const stores=towers.map(t=>t.store.energy).sort((a,b)=>a-b)
      const bank=objects.filter(o=>own(o)&&['spawn','extension'].includes(o.type)).reduce((s,o)=>s+o.store.energy,0)
      const frame={tick,towers:stores,bank,stock:storage?.store.energy??0,
        safe:status.defense?.safeMode,phase:status.wartime?.phase,goal:status.defense?.towerTarget||250,
        soldiers:objects.filter(o=>o.type==='creep'&&o.user===other.id&&o.room===home).length,
        live:active.length,miners:miners.length,cars:active.filter(c=>role(c)==='rc').length,
        ...summary}
      result.frames.push(frame)
      if([259,539,710,limit].includes(tick))console.log(variant,scenario,tick,JSON.stringify(frame))
    }
    prev=next
  }
  const last=result.frames.at(-1)
  Object.assign(summary,{towers:last.towers,bank:last.bank,stock:last.stock,live:last.live,longestRemoteGap:longest})
  if(profile)result.performance=require('./profile.cjs').summary(meter.samples,loop,modules,JSON.parse(fs.readFileSync(times)))
  if(load==='freight'&&limit===900){
    for(const k of ['north','raid','after'])delete result.performance.periods[k]
  }
  const file=profile?path.join(process.argv[7],patch+'-'+load+'.json'):path.join(results,[variant,scenario,limit].join('-')+'.json')
  fs.writeFileSync(file+'.tmp',JSON.stringify(result)+'\n')
  fs.renameSync(file+'.tmp',file)
  stop()
}
run().catch(stop)

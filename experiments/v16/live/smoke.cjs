'use strict'
// Short synthetic smoke. No snapshots of live players are used.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const {compile,isolated}=require('./build.cjs')
const [listen='33240',scenario='dry',source]=process.argv.slice(2)
assert(['dry','fed','shift','near'].includes(scenario))
const port=Number(listen), ticks=200
assert(Number.isInteger(port)&&port>=1024&&port<=65535)
if(!process.execArgv.includes('--no-node-snapshot')){
  const r=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],
    {stdio:'inherit',windowsHide:true})
  if(r.error)throw r.error
  process.exit(r.status??1)
}
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const dir=isolated('engine'), file=f=>path.join(dir,f)
const runners=file('runner.json')
fs.writeFileSync(file('shard.cjs'),"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;config.engine.on('playerSandbox',s=>s.run(\"Game.shard.name='shard3';\"))}}")
fs.writeFileSync(runners,JSON.stringify({mods:[file('shard.cjs')],bots:{}}))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({port,path:dir,logdir:file('logs'),modfile:file('mods.json')})
const start=server.startProcess.bind(server)
server.startProcess=(name,lib,env)=>start(name,lib,{...env,RUNNER_THREADS:'1',STORAGE_HOST:'127.0.0.1',
    MODFILE:name==='engine_runner'?runners:server.opts.modfile})
const C=server.constants
const summary={scenario,engine:require('@screeps/engine/package.json').version, ticks, compared:0,players:[]}
let failure, t=0
function exit(error){
  fs.writeFileSync(file('result.json'),JSON.stringify(summary,null,2))
  console.log(JSON.stringify(summary),dir)
  if(error)console.error(t,String(error.stack||error).slice(0,900))
  server.stop()
  process.exit(error?1:0)
}
server.on('error',exit)
const timer=setTimeout(()=>exit(Error('No progress')),90000)
async function setup(name,policy){
  const w=server.world,{db,env,pubsub}=server.common.storage
  const {version,modules}=compile(name,'shard3',source,policy==='baseline')
  // Negative control exists only inside the disposable test player's VM.
  if(policy==='unguarded'){
    assert(modules.review16.includes(' && fed(i)'))
    modules.review16=modules.review16.replace(' && fed(i)','')
    modules.main=modules.main.replace(version,'test-only-no-pile-guard')
  }
  const m=new TerrainMatrix()
  const shift=['near','shift'].includes(scenario), dx=shift?(scenario==='near'?15:17):0
  const mines=[[20+dx,22],[30+dx,22]],ctrl=[25+dx,31]
  for(let j=0;j<50;j++)for(const edge of [0,49])m.set(j,edge,'wall').set(edge,j,'wall')
  for(const [x,y] of [...mines,ctrl])m.set(x,y,'wall')
  await w.addRoom(name)
  await w.setTerrain(name,m)
  await w.addRoomObject(name,'controller',...ctrl,{level:0})
  for(const [x,y] of mines)await w.addRoomObject(name,'source',x,y,{energy:3000,energyCapacity:3000})
  await w.addRoomObject(name,'terminalNode',24,42,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  const bot=await w.addBot({username:policy,cpu:20,modules,room:name,x:25+dx,y:24})
  await db['rooms.objects'].update({room:name,type:'controller'},{$set:{level:4,downgradeTime:20000}})
  for(const x of [22,23,24,25,26,27,28,29]){
    await w.addRoomObject(name,'extension',x+dx,20,{user:bot.id,hits:C.EXTENSION_HITS,hitsMax:C.EXTENSION_HITS,
        store:{energy:50},storeCapacityResource:{energy:50}})
  }
  const memory={creeps:{},sentinel:42}
  if(policy==='unguarded'||policy==='handover')memory.v16Control={home:name,shard:'shard3',handover:true}
  if(policy==='redirect')memory.v16Control={home:name,shard:'shard3',redirect:true}
  if(scenario!=='dry')await w.addRoomObject(name,'energy',shift?29+dx:23,shift?21:29,
      {resourceType:C.RESOURCE_ENERGY,energy:1000})
  async function creep(role,field,x,y,body,slot=0){
    const key=role+field+'-'+slot,id='v13e-'+key+'-old'
    memory.creeps[id]={role,field,slot,key,v13e:true}
    await w.addRoomObject(name,'creep',x,y,{user:bot.id,name:id,body:body.map(type=>({type,hits:100})),
        store:{energy:0},storeCapacity:body.filter(b=>b===C.CARRY).length*50,hits:body.length*100,
        hitsMax:body.length*100,spawning:false,ageTime:1200,fatigue:0})
  }
  const small=[C.CARRY,C.CARRY,C.CARRY,C.MOVE,C.MOVE,C.MOVE]
  const large=[...Array(6).fill(C.CARRY),...Array(6).fill(C.MOVE)]
  for(const i of [0,1]){
    await creep('m',i,(i?29:21)+dx,21,[C.WORK,C.WORK,C.WORK,C.WORK,C.WORK,C.CARRY,C.MOVE,C.MOVE])
    await creep('c',i,shift&&i?1:((i?28:22)+dx),shift&&i?46:22,shift?large:small)
  }
  if(shift)await creep('c',0,24+dx,26,large,1)
  const key=env.keys.MEMORY+bot.id
  await env.set(key,JSON.stringify(memory))
  await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)failure=msg.error})
  const stats={policy,version:policy==='unguarded'?'test-only-no-pile-guard':version}
  summary.players.push(stats)
  return {name,key,stats}
}
function physical(os){
  return os.map(o=>[o.type,o.name||'',o.x,o.y,o.spawning?.name||'',o.store?.energy,o.progress,o.energy,o.hits,o.fatigue])
    .map(o=>JSON.stringify(o)).sort()
}
async function main(){
  const w=server.world
  await w.reset()
  const {env}=server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS)
  const cases=[await setup('E21N22','baseline'),await setup('E24N22','monitor'),await setup('E27N22',['near','shift'].includes(scenario)?'redirect':'handover')]
  if(scenario==='dry')cases.push(await setup('E28N22','unguarded'))
  await server.start()
  for(t=1;t<=ticks;t++){
    await server.tick()
    timer.refresh()
    if(failure)throw Error(failure)
    const snapshot=[]
    for(const {key,name,stats} of cases){
      const memory=JSON.parse(await env.get(key))
      const os=await w.roomObjects(name)
      const checked=memory.v13eStatus
      assert(checked?.ok,JSON.stringify(checked))
      assert.equal(checked.tick,t)
      assert.equal(memory.sentinel,42)
      if(stats.policy!=='baseline'){
        assert(memory.v16Review && !memory.v16Review.error,JSON.stringify(memory.v16Review))
        if(memory.v16Review.lastShift)stats.redirect??=memory.v16Review.lastShift
        if(memory.v16Review.lastHandover)stats.handover=memory.v16Review.lastHandover
      }
      const spawn=os.find(o=>o.type==='spawn')
      if(spawn.spawning&&!stats.firstSpawn)stats.firstSpawn=spawn.spawning.name
      const progress=os.find(o=>o.type==='controller').progress
      if(progress&&!stats.firstUpgrade)stats.firstUpgrade=t
      stats.upgrades=progress
      snapshot.push(physical(os))
    }
    assert.deepEqual(snapshot[0],snapshot[1])
    if(scenario==='dry'||scenario==='near')assert.deepEqual(snapshot[0],snapshot[2])
    summary.compared++
  }
  assert(!fs.readFileSync(file('logs/engine_processor.log'),'utf8').includes('Error processing room'))
  const [base,shadow,on]=summary.players
  assert.equal(shadow.handover,undefined)
  assert.equal(shadow.redirect,undefined)
  if(scenario==='near'){
    assert.equal(on.redirect,undefined)
  }else if(scenario==='shift'){
    assert(on.redirect>0,'No empty vehicle redirected')
  }else{
    assert.match(base.firstSpawn,/^v13e-c/)
    if(scenario==='fed'){
      assert.match(on.firstSpawn,/^v13e-u/)
      assert.equal(on.handover,1)
      assert(on.firstUpgrade&&base.firstUpgrade&&on.firstUpgrade<base.firstUpgrade)
    }else{
      assert.equal(on.handover,undefined)
      assert.equal(summary.players[3].handover,1)
      assert.equal(summary.players[3].upgrades,0)
      assert.equal(base.upgrades,0)
    }
  }
  exit()
}
main().catch(exit)

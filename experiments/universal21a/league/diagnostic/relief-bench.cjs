'use strict'
// Rebuild visible T8050 features. These are new synthetic games, never a
// continuation of the original Memory. No modifications to engine packages.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const scratch=path.join(__dirname,'scratch')
const seed=721767551,rotation=3,limit=600
const supply=process.env.RELIEF_SUPPLY==='1'
const cases=(supply?['Supply','Reserve']:['Corsair','Relief']).flatMap(version=>['normal','pressure'].map(load=>({version,load})))
function fixture(){
  const job=require('./dividend-lock.json').find(j=>j.seed===seed&&j.rotation===rotation)
  const d=require('../engine/score.cjs').read(path.join(__dirname,'results',job.id+'.json.gz'))
  require('../four/publish.cjs').validate(job,d,true)
  const i=job.roles[1],j=d.players[i].room,f=d.frames.find(f=>f.tick===8050)
  const structures=f.structures.filter(o=>o[0]===j&&['extension','road'].includes(o[3])).map(([,x,y,type])=>({type,x,y}))
  const crew=f.creeps.filter(c=>c[0]===i&&c[1]===j&&['m','u','w','c'].includes(c[4])).map(([, ,x,y,role,energy])=>({x,y,role,energy}))
  assert.equal(structures.filter(o=>o.type==='extension').length,3)
  assert.equal(crew.map(o=>o.role).sort().join(''),'cmmmm')
  assert.equal(f.scores[i].rcl,3)
  assert.equal(d.rooms[j],'W2N2')
  return {room:d.rooms[j],progress:f.scores[i].progress,bank:f.scores[i].bank,crew,structures}
}
// Same artificial bid in both arms. Keep the real planning and reservation
// checks. No targeting or opponents in this isolated starvation experiment.
function pressure(sp,homes,places,s,own){
  for(const c of own)if(c.memory.bid&&!c.spawning)c.moveTo(20,20)
  if(Game.time<2||sp.spawning||s.j.due||s.j.floor)return
  sp.spawnCreep([RANGED_ATTACK,MOVE],'bid-'+Game.time,{memory:{bid:true}})
}
async function game(server,TerrainMatrix,config){
  const {version,load}=config
  const trial=version==='Corsair'?'dividend':'relief'
  const {r,job}=require('./'+trial+'.cjs').build(seed,rotation)
  const {world}=r,i=job.roles[1],j=r.players[i].room
  assert.equal(job.versions[1],supply?'Relief':version)
  const modules={...r.modules[i]}
  if(supply)require('./relief-supply.cjs').apply(modules,version)
  if(load==='pressure')modules.block='module.exports='+pressure.toString()
  const {room,progress,bank,crew,structures}=fixture()
  const C=server.constants,w=server.world
  await w.reset()
  const {db,env,pubsub}=server.common.storage,objects=db['rooms.objects']
  await env.del(env.keys.ACTIVE_ROOMS)
  for(const [n,name]of world.rooms.entries()){
    await w.addRoom(name)
    const t=new TerrainMatrix()
    for(const [k,c] of [...world.terrain[n]].entries())if(c!=='0')t.set(k%50,Math.floor(k/50),c==='1'?'wall':'swamp')
    await w.setTerrain(name,t)
    for(const [x,y]of world.coords[n])await w.addRoomObject(name,'source',x,y,{energy:n===j?3000:1500,energyCapacity:n===j?3000:1500})
    await w.addRoomObject(name,'controller',...world.controllers[n],{level:0})
    const k=world.terrain[n].lastIndexOf('0',2448)
    await w.addRoomObject(name,'terminalNode',k%50,Math.floor(k/50),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  }
  const [x,y]=r.players[i].spawn
  const bot=await w.addBot({username:'North',cpu:300,room,x,y,modules}),user=bot.id
  await objects.update({room,type:'controller'},{$set:{level:3,progress,downgradeTime:10000,safeMode:0}})
  assert(bank<=300)
  await objects.update({room,type:'spawn'},{$set:{store:{energy:bank}}})
  for(const {type,x,y}of structures){
    const road=type==='road',hp=road?C.ROAD_HITS:C.EXTENSION_HITS
    await w.addRoomObject(room,type,x,y,{hits:hp,hitsMax:hp,...(road?{nextDecayTime:1000}:{user,store:{energy:0},storeCapacityResource:{energy:50}})})
  }
  const creeps={},slots=[0,0]
  for(const {role,x,y,energy} of crew){
    const field=x<25?0:1,slot=role==='c'?0:slots[field]++
    const key=role+field+'-'+slot,name='v13e-'+key+'-fixture'
    creeps[name]={key,v13e:true,role,slot,field}
    const parts=role==='m'?[C.WORK,C.WORK,C.CARRY,C.MOVE]:[C.CARRY,C.CARRY,C.CARRY,C.MOVE,C.MOVE,C.MOVE]
    const hits=parts.length*100
    await w.addRoomObject(room,'creep',x,y,{name,user,hits,hitsMax:hits,ageTime:1201,actionLog:{},spawning:false,
      body:parts.map(type=>({type,hits:100})),store:{energy},storeCapacity:50*parts.filter(p=>p===C.CARRY).length,fatigue:0})
  }
  const key=env.keys.MEMORY+user
  await env.set(key,JSON.stringify({creeps,rooms:{},v21h:{phase:'E',reason:'fixture',start:-8049,at:0,switches:1,rcl3:0,streak:{},low:0,high:0}}))
  let error
  await pubsub.subscribe('user:'+user+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})
  const seen=new Set(Object.keys(creeps)),births=[]
  let firstUpgrade=null,upgrades=0,state
  await server.start()
  for(let tick=1;tick<=limit;tick++){
    await server.tick()
    if(error)throw Error(error)
    const [raw,all]=await Promise.all([env.get(key),objects.find({room})])
    const m=JSON.parse(raw),st=m.v13eStatus
    assert(st?.ok&&st.tick===tick,st?.error||'missing status '+tick)
    if(tick===1)assert.equal(st.capacity,450)
    if(process.env.BENCH_TRACE&&[1,2,3,20,100,600].includes(tick)){
      console.log(tick,st.energy,st.spawning,m.v21i.j,m.v13e.lastSpawn,st.wartime?.pause,
        all.filter(o=>['creep','spawn','controller'].includes(o.type)).map(o=>[o.name||o.type,o.x,o.y,o.store?.energy,o.progress]))
    }
    state=m.relief
    upgrades=all.find(o=>o.type==='controller').progress-progress
    if(upgrades>0)firstUpgrade??=tick
    for(const c of all)if(c.type==='creep'&&!seen.has(c.name)){
      seen.add(c.name)
      const mem=m.creeps[c.name]
      births.push({tick,role:mem.bid?'bid':mem.role,cost:c.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0),relief:!!mem.relief})
    }
  }
  return {...config,limit,firstUpgrade,upgrades,births,state:state??null}
}
async function single(index,port){
  const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
  const dir=fs.mkdtempSync(path.join(scratch,'relief-bench-'))
  process.env.STORAGE_HOST='127.0.0.1'
  const server=new ScreepsServer({port,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
  const runner=path.join(dir,'runner.json'),mod=path.join(dir,'shard.cjs')
  fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
  fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
  const start=server.startProcess.bind(server)
  require('../../../economy/tri/engine.cjs').accelerated(server,(name,lib,env)=>start(name,lib,name==='engine_runner'?{...env,MODFILE:runner}:env),1)
  const stop=e=>{if(e)console.error(e);server.stop();process.exit(e?1:0)}
  server.on('error',stop)
  try{
    const result=await game(server,TerrainMatrix,cases[index])
    const log=fs.readFileSync(path.join(dir,'logs','engine_processor.log'),'utf8')
    assert(!log.includes('Error processing room'),log.slice(-1400))
    assert(result.births.length>0,'no spawn recorded, verify processing')
    fs.writeFileSync(path.join(scratch,'bench-'+index+'.json'),JSON.stringify(result))
    stop()
  }catch(e){stop(e)}
}
function run(){
  const out=[]
  for(let rep=1;rep<=2;rep++)for(const [index,c] of cases.entries()){
    const job=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',__filename,index,39841+index],{stdio:'inherit',windowsHide:true})
    assert.equal(job.status,0)
    const result=JSON.parse(fs.readFileSync(path.join(scratch,'bench-'+index+'.json')))
    assert.equal(result.version,c.version)
    assert.equal(result.load,c.load)
    console.log(rep,c.version,c.load,result.firstUpgrade,result.upgrades,result.state?.ticks,result.births.filter(b=>b.relief).length)
    out.push({rep,...result})
  }
  require('./pool.cjs').saveOnce(supply?'relief-supply-results.json':'relief-bench-results.json',{engine:require('@screeps/engine/package.json').version,fixture:fixture(),rows:out})
}
if(require.main===module){
  if(process.argv.length===2)run()
  else single(+process.argv[2],+process.argv[3]).catch(e=>{console.error(e);process.exit(1)})
}
module.exports={fixture,cases}

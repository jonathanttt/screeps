'use strict'
// Run each colony in a separate OS process, private storage port and temp folder.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
if(!process.execArgv.includes('--no-node-snapshot')){
  const job=spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
  if(job.error)throw job.error
  process.exit(job.status ?? 1)
}
const [variant,stage,protection,n='1800',p='38100']=process.argv.slice(2)
const limit=+n,port=+p
assert(['B','C'].includes(variant)&&['none','partial','ready','restart'].includes(stage)&&['available','locked'].includes(protection))
const restart = stage === 'restart'
if (restart) assert.equal(protection,'locked')
assert(Number.isInteger(limit)&&limit>0&&Number.isInteger(port)&&port>1024)
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const home='E53N17',north='E53N18'
const raid=require('./raid.json'),map=require('../fixture-84965224.json')
const {modules,manifest}=require(variant==='B'?'../../universalb/build.cjs':'../build.cjs').compile(home)
const label=[variant,stage,protection,limit].join('-')
const replay=process.env.V18C_REPLAY==='1' && !restart ? require('./trace.cjs')(label) : null
const dir=fs.mkdtempSync(path.join(__dirname,'run-'+label+'-'))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({path:dir,port,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
const start=server.startProcess.bind(server)
server.startProcess=(name,lib,env)=>start(name,lib,{...env,RUNNER_THREADS:'1',STORAGE_HOST:'127.0.0.1',MODFILE:name==='engine_runner'?path.join(dir,'runner.json'):server.opts.modfile})
fs.writeFileSync(path.join(dir,'shard.cjs'),"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;config.engine.on('playerSandbox',sandbox=>sandbox.run(\"Game.shard.name='shard3';\"))}}")
fs.writeFileSync(path.join(dir,'runner.json'),JSON.stringify({mods:[path.join(dir,'shard.cjs')],bots:{}}))
const w=server.world,C=server.constants
const result={variant,stage,protection,limit,attackSnapshot:raid.t,terrainSnapshot:map.t,engine:require('@screeps/engine/package.json').version,build:manifest.version}
let tick=0
const stop=err=>{
 if(err)console.error(label,tick,err.stack||err)
 else if(replay){
   try{replay.finish(result)}catch(e){console.error(e);err=e}
 }else{
   const target=path.join(__dirname,'results')
   fs.mkdirSync(target,{recursive:true})
   fs.writeFileSync(path.join(target,label+'.json'),JSON.stringify(result)+'\n')
   console.log(label,result.build,result.summary)
 }
 server.stop()
 process.exit(err?1:0)
}
server.on('error',stop)
function memory(o){
 const [,kind,slot]=o.name.split('-')
 if(/^[cmu]\d+$/.test(kind))return {v13e:true,key:kind+'-'+slot,role:kind[0],field:+kind.slice(1),slot:+slot,out:kind[0]==='c'&&o.energy>0&&o.x>10}
 if(['d','b'].includes(kind))return {v13e:true,role:kind,infra:true}
 return {v13e:true,role:kind,remote:true,home,target:kind==='scout'?'E53N16':north,returning:kind==='rc'&&o.energy>0}
}
async function run(){
 await w.reset()
 const {db,env,pubsub}=server.common.storage
 await env.del(env.keys.ACTIVE_ROOMS)
 const foreign=await db.users.insert({username:'ForeignTransit',active:0,cpu:0,cpuAvailable:0})
 const rooms=[home,north,'E53N16','E52N17','E54N17']
 for(const name of rooms){
   const snap=map.rooms[name]
   await w.addRoom(name)
   const terrain=new TerrainMatrix()
   const bits=snap.terrain[0].terrain
   assert.equal(bits.length,2500)
   for(let i=0;i<2500;i++)if(+bits[i])terrain.set(i%50,Math.floor(i/50),(+bits[i])&1?'wall':'swamp')
   for(const {type,x,y} of snap.a.objects){
     if(type==='controller'){
       const controller={level:0}
       if(name==='E53N16'||name==='E52N17')controller.reservation={user:foreign._id,endTime:5000}
       if(name==='E54N17')Object.assign(controller,{user:foreign._id,level:5,progress:0,downgradeTime:10000})
       await w.addRoomObject(name,type,x,y,controller)
     }else if(type==='source'&&name!==home&&name!==north)
       await w.addRoomObject(name,type,x,y,{energy:3000,energyCapacity:3000})
     else if(type==='terminalNode')
       await w.addRoomObject(name,type,x,y,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
     else if(type==='constructedWall')terrain.set(x,y,'wall')
   }
   await w.setTerrain(name,terrain)
 }
 const bot=await w.addBot({username:'Economy',cpu:100,room:home,x:14,y:23,modules})
 const objects=db['rooms.objects'],creeps={}
 // Separate post-raid test. Start on the first tick after the clearance
 // window, with empty extensions, no surviving units and the spawn at 300.
 const records=restart ? raid.objects.filter(o=>o.type!=='creep')
   .map(o=>o.type==='extension'?{...o,energy:0}:o) : raid.objects.slice()
 // A controlled half-finished build includes a worker, unlike the original no-tower room.
 if(stage==='partial'){
   await w.addRoomObject(home,'constructionSite',23,8,{user:bot.id,structureType:'tower',progress:2500,progressTotal:5000})
   records.push({type:'creep',room:home,x:22,y:11,parts:['work','work','carry','carry','carry','move','move','move'],ttl:900,energy:100,name:'v13e-b-lab',fatigue:0})
 }
 if(stage==='ready')for(const [x,y] of [[23,8],[22,9]])
   await w.addRoomObject(home,'tower',x,y,{user:bot.id,hits:C.TOWER_HITS,hitsMax:C.TOWER_HITS,store:{energy:250},storeCapacityResource:{energy:1000},actionLog:{},notifyWhenAttacked:true})
 for(const o of records){
   const {room,type,x,y,energy,parts,name,fatigue}=o
   if(type==='controller'&&room===home)
     await objects.update({room,type},{$set:{level:o.level,progress:o.progress,downgradeTime:80000,safeMode:0,safeModeAvailable:protection==='locked'?0:o.available}})
   if(type==='source')await w.addRoomObject(room,type,x,y,{energy,energyCapacity:o.capacity,nextRegenerationTime:o.regen+1})
   if(type==='road')await w.addRoomObject(room,type,x,y,{hits:o.hits,hitsMax:o.hitsMax,nextDecayTime:o.decay+1})
   if(type==='extension')await w.addRoomObject(room,type,x,y,{user:bot.id,hits:C.EXTENSION_HITS,hitsMax:C.EXTENSION_HITS,store:{energy},storeCapacityResource:{energy:50},notifyWhenAttacked:true})
   if(type==='creep'){
     if(!o.enemy)creeps[name]=memory(o)
     await w.addRoomObject(room,type,x,y,{name,user:o.enemy?'2':bot.id,body:parts.map(type=>({type,hits:100})),hits:parts.length*100,hitsMax:parts.length*100,
       ageTime:1+o.ttl,store:{energy},storeCapacity:parts.filter(p=>p==='carry').length*50,spawning:false,fatigue,actionLog:{}})
   }
 }
 const key=env.keys.MEMORY+bot.id
 await env.set(key,JSON.stringify({v13eDefense:{entry:[28,0]},v13e:{since:-20000,...(restart?{war:{last:-3}}:{})},creeps}))
 let error
 await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})
 const observe=require('./measure.cjs')(result,await objects.find({}),bot.id,C,home)
 await server.start()
 console.log(label,manifest.version,'running')
 for(tick=1;tick<=limit;tick++){
   await server.tick()
   if(error)throw Error(error)
   const [all,raw,log]=await Promise.all([objects.find({}),env.get(key),env.hget(env.keys.ROOM_EVENT_LOG,home)])
   const status=JSON.parse(raw).v13eStatus
   if(!status?.ok||status.version!==manifest.version)throw Error('AI error T'+tick+' '+(status?.error||'no status'))
   observe(tick,status,all,JSON.parse(log||'[]'))
   if(replay)replay.capture(tick,status,all,result.summary)
   if(tick%300===0)console.log(label,tick,JSON.stringify(result.frames.at(-1)))
 }
 stop()
}
run().catch(stop)

'use strict'
// Official local Screeps engine, using the public T84965224 terrain and room
// object snapshot. This does not connect to the Steam client or live shard.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
if(!process.execArgv.includes('--no-node-snapshot')){
  const job=spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
  if(job.error)throw job.error
  process.exit(job.status ?? 1)
}
const mode=process.argv[2]||'south',limit=+(process.argv[3]||2400),port=+(process.argv[4]||37960)
assert(['south','north','defense','safe'].includes(mode))
const trial=mode==='defense'||mode==='safe'
const map=require('./fixture-84965224.json')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const rooms=['E53N17','E53N18','E53N16','E52N17','E52N16','E52N15','E53N15']
const home=rooms[0],dest=mode==='south'?'E52N15':'E53N18'
const {modules,manifest}=require('./build.cjs').compile(home)
const dir=fs.mkdtempSync(path.join(__dirname,'run-'+mode+'-'))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({path:dir,port,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
const start=server.startProcess.bind(server)
server.startProcess=(name,lib,env)=>start(name,lib,{...env,RUNNER_THREADS:'1',STORAGE_HOST:'127.0.0.1',MODFILE:name==='engine_runner'?path.join(dir,'runner.json'):server.opts.modfile})
fs.writeFileSync(path.join(dir,'shard.cjs'),"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;config.engine.on('playerSandbox',sandbox=>sandbox.run(\"Game.shard.name='shard3';\"))}}")
fs.writeFileSync(path.join(dir,'runner.json'),JSON.stringify({mods:[path.join(dir,'shard.cjs')],bots:{}}))
const w=server.world,C=server.constants
const result={mode,snapshot:map.t,engine:require('@screeps/engine/package.json').version,build:manifest.version,rooms,dest,limit,events:[],frames:[],errors:[],first:{},delivered:0,engineTransferred:0,spawned:0}
let tick=0
const stop=(err)=>{if(err){result.errors.push({tick,error:String(err.stack||err)});console.error(err.stack||err)}
 const file=err?path.join(dir,'failed.json'):path.join(__dirname,mode+'-defense-result.json')
 fs.writeFileSync(file,JSON.stringify(result)+'\n')
 console.log(file, result.build, tick, result.delivered, result.battle)
 server.stop();process.exit(err?1:0)}
server.on('error',stop)
async function run(){
 await w.reset()
 const {db,env,pubsub}=server.common.storage
 await env.del(env.keys.ACTIVE_ROOMS)
 const foreign=await db.users.insert({username:'ForeignTransit',active:0,cpu:0,cpuAvailable:0})
 for(const name of rooms){
   const snap=map.rooms[name]
   assert(snap?.a?.ok)
   await w.addRoom(name)
   const terrain=new TerrainMatrix()
   const bits=snap.terrain[0].terrain
   assert.equal(bits.length,2500)
   assert([...bits].filter(n=>(+n)&1).length>50,'Missing real terrain walls in '+name)
   for(let i=0;i<2500;i++)if(+bits[i])terrain.set(i%50,Math.floor(i/50),(+bits[i])&1?'wall':'swamp')
   for(const o of snap.a.objects){
     const {x,y,type}=o
     if(type==='controller'){
       const controller={level:0}
       if(name==='E53N16'||name==='E52N16'||name==='E52N17')controller.reservation={user:foreign._id,endTime:limit+1000}
       if(name==='E53N15'||mode==='south'&&name==='E53N18'||mode==='north'&&name==='E52N15')Object.assign(controller,{user:foreign._id,level:5,progress:0,downgradeTime:limit+5000})
       await w.addRoomObject(name,type,x,y,controller)
     }else if(type==='source'){
       await w.addRoomObject(name,type,x,y,{energy:3000,energyCapacity:3000})
     }else if(type==='road'){
       await w.addRoomObject(name,type,x,y,{hits:C.ROAD_HITS,hitsMax:C.ROAD_HITS,nextDecayTime:limit+500})
     }else if(type==='terminalNode'){
       await w.addRoomObject(name,type,x,y,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
     }else if(['constructedWall'].includes(type)){
       terrain.set(x,y,'wall')
     }
   }
   await w.setTerrain(name,terrain)
 }
 const bot=await w.addBot({username:'V18BTest',cpu:40,room:home,x:14,y:23,modules})
 await db['rooms.objects'].update({room:home,type:'controller'},{$set:{level:trial?5:4,downgradeTime:80000,safeMode:0,safeModeAvailable:4}})
 const snap=map.rooms[home]
 for(const o of snap.a.objects.filter(o=>o.type==='extension'))
   await w.addRoomObject(home,'extension',o.x,o.y,{user:bot.id,hits:C.EXTENSION_HITS,hitsMax:C.EXTENSION_HITS,store:{energy:50},storeCapacityResource:{energy:50},notifyWhenAttacked:true})
 const key=env.keys.MEMORY+bot.id
 await env.set(key,JSON.stringify({sentinel:1,...(trial?{v13eDefense:{entry:[28,0]}}:{})}))
 let error
 await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})
 await server.start()
 const objects=db['rooms.objects']
 const observe=trial && require('./test/battle.cjs')(result,w,bot,home,C)
 let prior=0
 for(tick=1;tick<=limit;tick++){
   await server.tick()
   if(error)throw Error(error)
   const [all,raw]=await Promise.all([objects.find({}),env.get(key)])
   const mem=JSON.parse(raw),status=mem.v13eStatus
   if(status?.ok!==true)throw Error('AI error T'+tick+' '+(status?.error||'no status'))
   const cargo=all.filter(o=>o.type==='creep'&&o.user===bot.id&&o.name.startsWith('v13e-')&&mem.creeps?.[o.name]?.remote)
   const remote=mem.v13e?.remoteStatus
   const rawEvents=await env.hget(env.keys.ROOM_EVENT_LOG,home)
   if(trial){
     if(await observe(tick,status,all,JSON.parse(rawEvents||'[]')))return stop()
     continue
   }
   for(const e of JSON.parse(rawEvents||'[]'))if(e.event===C.EVENT_TRANSFER&&e.data.resourceType==='energy'&&cargo.some(c=>c._id===e.objectId)){
     result.engineTransferred+=e.data.amount
     result.events.push({tick,kind:'engine-transfer',amount:e.data.amount,room:home,creep:cargo.find(c=>c._id===e.objectId)?.name})
   }
   if(remote?.spawned)result.spawned++
   result.delivered=remote?.delivered||0
   if(result.delivered>prior){result.events.push({tick,kind:'unload',energy:result.delivered-prior,target:remote.target});result.first.unload??=tick;prior=result.delivered}
   for(const c of cargo){
     if(c.room===dest)result.first.destination??=tick
     if(c.room==='E52N17')result.first.westTransit??=tick
     if(c.room==='E53N16')result.first.firstTransit??=tick
     if(c.room==='E52N16')result.first.secondTransit??=tick
   }
   if(cargo.length||tick%10===0||result.delivered>0&&tick===result.first.unload)
     result.frames.push({tick,target:remote?.target,phase:remote?.phase,delivered:result.delivered,
       cargo:cargo.map(c=>({name:c.name,role:mem.creeps[c.name]?.role,room:c.room,x:c.x,y:c.y,energy:c.store?.energy||0})),
       ...(tick%50===0||result.delivered>0&&tick===result.first.unload?{territory:remote?.territory?.map(r=>({name:r.name,owner:r.owner,reservation:r.reservation,blocked:r.blocked,net:r.net}))}:{})})
   if(result.delivered>=100&&result.delivered===result.engineTransferred)break
 }
 if(trial)throw Error('Defense scenario incomplete at T'+tick)
 if(!result.delivered)throw Error('No remote unload by T'+tick)
 assert.equal(result.delivered,result.engineTransferred,'Memory counter differs from engine transfer log')
 stop()
}
run().catch(stop)

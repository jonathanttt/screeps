'use strict'
// Run each colony in a separate OS process, private storage port and temp folder.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
if(!process.execArgv.includes('--no-node-snapshot')){
  const job=spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
  if(job.error)throw job.error
  process.exit(job.status ?? 1)
}
const [variant,id,p='39900',length]=process.argv.slice(2)
const scenario=require('./cases.cjs')[id]
const limit=Number(length||scenario.n),port=+p
const schedule=/^[GS]{3}$/.test(variant)
assert((['A','C'].includes(variant)||variant==='P'&&scenario.patrol||schedule&&id==='savings'&&limit===3000)&&Number.isInteger(limit)&&limit>0&&Number.isInteger(port)&&port>1024)
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const home=scenario.single?'E52N15':'E53N17',north='E53N18'
const raid=require('../../universalc/lab/raid.json'),map=require('../../universalc/fixture-84965224.json')
const {modules,manifest}=require(variant==='C'?'../../universalc/build.cjs':'../build.cjs').compile(home)
if(variant==='P'){
 require('./intercept.cjs').install(modules)
 manifest.version+='-P'
 modules.main=modules.main.replace(/21a-[a-f0-9]{10}/,manifest.version)
}
if(schedule){
 // Lab-only override. Run complete independent rollouts. All modes share the
 // same live state estimator. No market, danger or defense overrides.
 modules.director += `
 const baseRun=module.exports.run
 module.exports.run=function(...args){
   const d=baseRun(...args)
   if(!['economy','expand','reserve'].includes(d.mode)||d.metrics.threats||d.metrics.nearby)return d
   const save='${variant}'[Math.floor((Game.time-1)/1000)]==='S'
   return Object.assign(d,save?{mode:'reserve',reason:'controlS',workCap:15,buffer:6000,remote:'hold',priority:['income','reserve']}:
    {mode:'economy',reason:'controlG',workCap:20,buffer:3000,remote:'open',priority:['income','invest','upgrade']})
 }`
 manifest.version+='-'+variant
 modules.main=modules.main.replace(/21a-[a-f0-9]{10}/,manifest.version)
}
const label=[variant,id,limit].join('-')
const scratch=path.resolve(__dirname,'../scratch'),dest=path.resolve(__dirname,'../results')
for(const q of [scratch,dest])fs.mkdirSync(q,{recursive:true})
const dir=fs.mkdtempSync(path.join(scratch,label+'-'))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({path:dir,port,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
const start=server.startProcess.bind(server)
server.startProcess=(name,lib,env)=>start(name,lib,{...env,RUNNER_THREADS:'1',STORAGE_HOST:'127.0.0.1',MODFILE:name==='engine_runner'?path.join(dir,'runner.json'):server.opts.modfile})
fs.writeFileSync(path.join(dir,'shard.cjs'),"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;config.engine.on('playerSandbox',sandbox=>sandbox.run(\"Game.shard.name='shard3';\"))}}")
fs.writeFileSync(path.join(dir,'runner.json'),JSON.stringify({mods:[path.join(dir,'shard.cjs')],bots:{}}))
const w=server.world,C=server.constants
const result={variant,id,limit,home,engine:require('@screeps/engine/package.json').version,build:manifest.version,terrainSnapshot:map.t,raidSnapshot:raid.t}
let tick=0
function stop(err){
 if(err)console.error(label,tick,err.stack||err)
 else {
   fs.writeFileSync(path.join(dest,label+'.json'),JSON.stringify(result)+'\n')
   console.log('Verified',label,result.build,result.summary)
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
 const rooms=result.rooms=scenario.single?[home,'E52N16','E53N15']:[home,north,'E53N16','E52N17','E54N17']
 result.maps=[]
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
     }else if(type==='source'&&(scenario.single||name!==home&&name!==north))
       await w.addRoomObject(name,type,x,y,{energy:3000,energyCapacity:3000})
     else if(type==='terminalNode')
       await w.addRoomObject(name,type,x,y,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
     else if(type==='constructedWall')terrain.set(x,y,'wall')
   }
   result.maps.push({name,terrain:bits,controller:snap.a.objects.filter(o=>o.type==='controller').map(o=>[o.x,o.y])[0],sources:snap.a.objects.filter(o=>o.type==='source').map(o=>[o.x,o.y]),walls:snap.a.objects.filter(o=>o.type==='constructedWall').map(o=>[o.x,o.y])})
   await w.setTerrain(name,terrain)
 }

 const bot=await w.addBot({username:'Economy',cpu:100,room:home,x:14,y:23,modules})
 let patrol
 if(scenario.patrol){
   let pos=23*50+12
   const m=result.maps[4]
   while(m.terrain[pos]!=='0'||pos%50===0||pos%50===49)pos++
   patrol=await w.addBot({username:'Patrol',cpu:100,room:m.name,x:pos%50,y:Math.floor(pos/50),spawnName:'Escort',modules:{
    main:`module.exports.loop=function(){
      const c=Game.creeps.NeutralVisitor
      if(!c)return
      const mode='${scenario.patrol}'
      if(mode==='leaving'){c.moveTo(12,12,{range:0});return}
      if(mode!=='chasing')return
      const visitors=c.room.find(FIND_HOSTILE_CREEPS)
      const victim=c.pos.findClosestByRange(visitors.filter(o=>o.name.startsWith('v13e-rc-')))||c.pos.findClosestByRange(visitors)
      if(!victim)return
      if(c.pos.isNearTo(victim))c.attack(victim)
      else c.moveTo(victim,{reusePath:0})
     }`}})
 }
 const objects=db['rooms.objects'],creeps={}
 const records=raid.objects.filter(o=>!scenario.single&&(!scenario.fresh||o.type==='source')&&
   (o.type!=='creep'||(!scenario.restart&&(!o.enemy||scenario.npc))))
   .map(o=>scenario.restart&&o.type==='extension'?{...o,energy:0}:o)
 if(scenario.partial){
   await w.addRoomObject(home,'constructionSite',23,8,{user:bot.id,structureType:'tower',progress:2500,progressTotal:5000})
   records.push({type:'creep',room:home,x:22,y:11,parts:['work','work','carry','carry','carry','move','move','move'],ttl:900,energy:100,name:'v13e-b-lab',fatigue:0})
 }
 if(scenario.stock!=null)await w.addRoomObject(home,'storage',14,22,{user:bot.id,hits:C.STORAGE_HITS,hitsMax:C.STORAGE_HITS,store:{energy:scenario.stock},storeCapacity:C.STORAGE_CAPACITY,notifyWhenAttacked:true})
 if(scenario.towers)for(const [x,y] of [[23,8],[22,9]].slice(0,scenario.towers))
   await w.addRoomObject(home,'tower',x,y,{user:bot.id,hits:C.TOWER_HITS,hitsMax:C.TOWER_HITS,store:{energy:250},storeCapacityResource:{energy:1000},actionLog:{},notifyWhenAttacked:true})
 if(!scenario.fresh)await objects.update({room:home,type:'controller'},{$set:{level:scenario.level,progress:scenario.progress||0,downgradeTime:scenario.demote?2:80000,upgradeBlocked:scenario.demote?3:0,safeMode:scenario.safe||0,safeModeAvailable:scenario.safeAvailable||0}})
 for(const o of records){
   const {room,type,x,y,energy,parts,name,fatigue}=o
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
 await env.set(key,JSON.stringify({v13eDefense:{entry:[28,0]},v13e:{since:-20000,...(scenario.restart?{war:{last:-3}}:{})},creeps}))
 let error
 await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})

 const initial=await objects.find({})
 if(patrol)await pubsub.subscribe('user:'+patrol.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})
 const record=require('./observe.cjs')(result,initial,bot.id,C)
 await server.start()
 console.log(label,manifest.version,'running')
 for(tick=1;tick<=limit;tick++){
   if(tick===121&&(scenario.watch||patrol)){
     const remote=!!patrol||scenario.watch==='north'
     const room=remote?north:home
     const pos=patrol?[24,10]:remote?[33,6]:[28,1]
     const parts=remote?['move','attack']:['move']
     const busy=await objects.find({room})
     let [x,y]=pos
     const terrain=result.maps.find(r=>r.name===room).terrain
     for(let i=0;i<2500;i++){
       if(x>0&&y>0&&x<49&&y<49&&!(terrain[x+y*50]&1)&&!busy.some(o=>o.x===x&&o.y===y))break
       x=(pos[0]+i+1)%48+1;y=pos[1]+Math.floor(i/48)
     }
     await w.addRoomObject(room,'creep',x,y,{name:'NeutralVisitor',user:patrol?patrol.id:foreign._id,body:parts.map(type=>({type,hits:100})),hits:100*parts.length,hitsMax:100*parts.length,ageTime:tick+180,store:{energy:0},storeCapacity:0,spawning:false,fatigue:0,actionLog:{}})
   }
   await server.tick()
   if(error)throw Error(error)
   const [all,raw,logs]=await Promise.all([objects.find({}),env.get(key),Promise.all(rooms.map(r=>env.hget(env.keys.ROOM_EVENT_LOG,r)))])
   const mem=JSON.parse(raw),status=mem.v13eStatus
   if(!status?.ok||status.version!==manifest.version)throw Error('AI error T'+tick+' '+(status?.error||'no status'))
   record(tick,status,all,logs.map(l=>JSON.parse(l||'[]')))
   if(!(tick%500))console.log(label,tick,result.summary.upgrades,status.decision?.mode)
 }
 assert.equal(Number(await w.gameTime),limit+1)
 assert.equal((await bot.getData('gcl'))-1,result.summary.upgrades)
 assert.equal(result.frames.at(-1).t,limit)
 stop()
}
run().catch(stop)

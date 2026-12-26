'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const rooms={...require('../west/terrain.json'),...require('./more.json')}
const {orders}=require('../west/plan.cjs')
const [mode,scenario,port='40816',duration=1500]=process.argv.slice(2)
assert(['home','one','portfolio','reinvest'].includes(mode)&&['renew','defend'].includes(scenario))
assert(process.execArgv.includes('--no-node-snapshot'))
const west='E52N17',ours='E53N17',rival='E51N17',north='E53N18',south='E53N16',guarded=scenario==='defend'
const limit=1500,capital=3316,reserve=700
const lines=[{key:north,dock:[35,6],stock:0,rate:9,active:true,remaining:6,renew:0},
 {key:west,dock:[37,9],stock:2000,rate:0,active:false,remaining:186,renew:3},
 {key:south,dock:[45,7],stock:1132,rate:9,life:392,active:false,remaining:359,renew:0}]
for(const l of lines)l.ctrl=rooms[l.key].controller
const file=f=>path.join(__dirname,f),read=f=>fs.readFileSync(file(f),'utf8').replaceAll('\r\n','\n')
fs.mkdirSync(file('../scratch'),{recursive:true})
const tmp=fs.mkdtempSync(file('../scratch/frontier-'))
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({port:Number(port),path:tmp,logdir:path.join(tmp,'logs'),modfile:path.join(tmp,'mods.json')})
const start=server.startProcess.bind(server)
server.startProcess=(name,lib,env)=>start(name,lib,{...env,RUNNER_THREADS:'1',STORAGE_HOST:'127.0.0.1',MODFILE:server.opts.modfile})
const w=server.world,C=server.constants
const ledger=Object.fromEntries(lines.map(l=>[l.key,{received:0,cost:0,spawnTicks:0,held:0,lost:0}]))
const report={mode,scenario,duration:+duration,engine:require('@screeps/engine/package.json').version,
 fingerprint:require('node:crypto').createHash('sha256').update(['bench.cjs','allocate.js','pilot.js','south.js','../west/plan.cjs','../west/policy.js','../west/terrain.json','more.json'].map(read).join('\n')).digest('hex'),
 capital,reserve,ledger,decisions:[],orders:[],received:0,cost:0,net:0,minBalance:capital,trace:[]}
let t=0,error,me
const timer=setTimeout(()=>exit(Error('timeout')),120000)
function exit(e){
 if(e)console.error(t,e.stack||e)
 else{
  console.log(JSON.stringify(report.decisions),JSON.stringify(ledger),report.net)
  const dir=file(+duration===limit?'data':'../scratch')
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,'front-'+scenario+'-'+mode+'.json'),JSON.stringify(report)+'\n')
 }
 server.stop()
 process.exit(e?1:0)
}
server.on('error',exit)
async function setup(){
 const {db,pubsub}=server.common.storage
 for(const [room,d] of Object.entries(rooms)){
  await w.addRoom(room)
  const terrain=new TerrainMatrix()
  for(let i=0;i<2500;i++){
   const bit=Number(d.terrain[i])
   if(bit)terrain.set(i%50,Math.floor(i/50),bit&1?'wall':'swamp')
  }
  for(const [x,y] of [...d.walls,...d.other,...(room==='E51N16'?[...d.extensions,d.storage,d.spawn]:[])])terrain.set(x,y,'wall')
  // Restrict pathfinding to the seven rooms with measured terrain.
  for(let n=0;n<50;n++){
   if(room===north||room.endsWith('17')&&room!==ours)terrain.set(n,0,'wall')
   if(room.endsWith('16'))terrain.set(n,49,'wall')
   if(room.startsWith('E53')||room==='E52N16')terrain.set(49,n,'wall')
   if(room.startsWith('E51')||room===north||room===south)terrain.set(0,n,'wall')
  }
  await w.setTerrain(room,terrain)
  await w.addRoomObject(room,'terminalNode',...(d.node||{E51N17:[39,44],E52N17:[12,8],E53N17:[46,30]}[room]),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  await w.addRoomObject(room,'controller',...d.controller,{level:0})
  for(const [x,y] of d.roads)await w.addRoomObject(room,'road',x,y,{hits:5000,hitsMax:5000,nextDecayTime:1000})
  if(!ledger[room])continue
  for(const [x,y,energy,hits,nextDecayTime] of d.containers)await w.addRoomObject(room,'container',x,y,{store:{energy},storeCapacity:2000,hits,hitsMax:250000,nextDecayTime})
  for(const [x,y,energy,energyCapacity,nextRegenerationTime] of d.sources)await w.addRoomObject(room,'source',x,y,{energy,energyCapacity,nextRegenerationTime})
 }
 for(const room of [ours,rival]){
  const us=room===ours,d=rooms[room]
  const cfg=us?{home:ours,lines,mode,end:limit,capital,reserve}:{ours:false,queue:orders('hold',guarded,false)}
  const main=us?read('pilot.js'):read('../west/policy.js').replace('const role=c.name.split', 'if(c.name==="south")return require("south")(c);const role=c.name.split')
  const extra=us?{allocate:read('allocate.js')}:{south:read('south.js')}
  const bot=await w.addBot({username:us?'Home':'Opponent',cpu:150,room,x:d.spawn[0],y:d.spawn[1],modules:{main,...extra,config:'module.exports='+JSON.stringify(cfg)}})
  const user=bot.id
  if(us)me=String(user)
  await pubsub.subscribe('user:'+user+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error
   for(const line of msg.messages?.log||[])if(line.startsWith('DECISION '))report.decisions.push(JSON.parse(line.slice(9).replaceAll('&#x22;','"')))})
  await db['rooms.objects'].update({room,type:'controller'},{$set:{level:us?6:7,downgradeTime:90000,safeMode:0}})
  await w.addRoomObject(room,'storage',...d.storage,{user,store:{energy:0},storeCapacity:C.STORAGE_CAPACITY,hits:C.STORAGE_HITS,hitsMax:C.STORAGE_HITS})
  for(const [x,y] of d.extensions)await w.addRoomObject(room,'extension',x,y,{user,store:{energy:50},storeCapacityResource:{energy:50},hits:C.EXTENSION_HITS,hitsMax:C.EXTENSION_HITS})
  async function startCreep(room,name,x,y,ttl,parts){
   const body=[...parts].map(c=>({type:({q:'claim',m:'move',w:'work',c:'carry'})[c],hits:100}))
   await w.addRoomObject(room,'creep',x,y,{name,user,body,store:{energy:0},storeCapacity:parts.split('c').length*50-50,hits:body.length*100,hitsMax:body.length*100,spawning:false,ageTime:ttl+1,fatigue:0})
  }
  if(us){
   await db['rooms.objects'].update({room:north,type:'controller'},{$set:{reservation:{user,endTime:7}}})
   await startCreep(north,'mine_'+north,35,6,1138,'wwwwwcmm')
   await startCreep(north,'claim_'+north,22,39,559,'qm')
   await startCreep(north,'cart_'+north+'_a',33,8,1181,'ccccccmmmmmm')
   await startCreep(north,'cart_'+north+'_b',25,41,1359,'ccccccmmmmmm')
   continue
  }
  await db['rooms.objects'].update({room:south,type:'controller'},{$set:{reservation:{user,endTime:360}}})
  await startCreep(south,'south',45,7,392,'wwwwwwwwwwwwwwwcmmmmmmmm')
  await db['rooms.objects'].update({room:west,type:'controller'},{$set:{reservation:{user,endTime:187}}})
  await startCreep(west,'claim_old',9,16,361,'qqqmmm')
  await startCreep(west,'mine_old',8,34,999,'wwwwwwcmmmmmm')
 }
}

async function run(){
 await w.reset()
 const {db,env}=server.common.storage,obj=db['rooms.objects']
 await env.del(env.keys.ACTIVE_ROOMS)
 await setup()
 await server.start()
 const known=new Map(),dead=new Set()
 for(t=1;t<=+duration;t++){
  await server.tick();timer.refresh()
  if(error)throw Error(error)
  const [all,raw]=await Promise.all([obj.find({type:{$in:['creep','storage','controller','tombstone']}}),env.hget(env.keys.ROOM_EVENT_LOG,ours)])
  let bank
  for(const o of all){
   const id=String(o._id),us=String(o.user)===me
   if(o.type==='controller'&&ledger[o.room]&&String(o.reservation?.user)===me)ledger[o.room].held++
   if(o.type==='storage'&&us)bank=o
   if(o.type==='tombstone'&&us&&!dead.has(id)){
    dead.add(id)
    if(o.creepTicksToLive>1)ledger[o.creepName.split('_')[1]].lost++
   }
   if(o.type!=='creep'||known.has(id))continue
   const k=o.name.split('_')[1]
   known.set(id,k)
   if(!o.spawning)continue
   if(us){
    const cost=o.body.reduce((a,b)=>a+C.BODYPART_COST[b.type],0)
    assert(cost<=700)
    report.cost+=cost;ledger[k].cost+=cost;ledger[k].spawnTicks+=o.body.length*C.CREEP_SPAWN_TIME
    report.orders.push([t,o.name,cost])
   }
   for(const [type,energy] of [['spawn',300],['extension',50]])await obj.update({room:o.room,type},{$set:{store:{energy}}},{multi:true})
  }
  for(const e of JSON.parse(raw||'[]'))if(e.event===C.EVENT_TRANSFER&&String(e.data.targetId)===String(bank._id)){
   ledger[known.get(String(e.objectId))].received+=e.data.amount
   report.received+=e.data.amount
  }
  assert.equal(report.received,bank.store.energy)
  report.net=report.received-report.cost
  report.minBalance=Math.min(report.minBalance,capital+report.net)
  assert(report.minBalance>=reserve)
  if(t%100===0||t===+duration){
   report.trace.push([t,report.received,report.cost,...lines.map(l=>ledger[l.key].received)])
   if(t%500===0||+duration<limit)console.log(report.trace.at(-1),all.filter(o=>o.type==='creep'&&String(o.user)===me).map(o=>o.name+'@'+o.room+'-'+o.x+','+o.y+':'+o.store.energy).join(' '))
  }
 }
 assert(!fs.readFileSync(path.join(tmp,'logs/engine_processor.log'),'utf8').includes('Error processing room'))
 exit()
}
run().catch(exit)

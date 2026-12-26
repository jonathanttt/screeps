'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const rooms=require('./terrain.json'),{modes,scenarios,orders,limit}=require('./plan.cjs')
const [mode,scenario,port='40811',duration=limit]=process.argv.slice(2)
assert(Object.hasOwn(modes,mode)&&scenarios.includes(scenario))
assert(process.execArgv.includes('--no-node-snapshot'))
const west='E52N17',ours='E53N17',rival='E51N17',guarded=scenario==='defend'
const file=f=>path.join(__dirname,f)
fs.mkdirSync(file('../scratch'),{recursive:true})
const tmp=fs.mkdtempSync(file('../scratch/west-'))
const main=fs.readFileSync(file('policy.js'),'utf8')
process.env.STORAGE_HOST='127.0.0.1'
const server=new ScreepsServer({port:Number(port),path:tmp,logdir:path.join(tmp,'logs'),modfile:path.join(tmp,'mods.json')})
const start=server.startProcess.bind(server)
server.startProcess=(name,lib,env)=>start(name,lib,{...env,RUNNER_THREADS:'1',STORAGE_HOST:'127.0.0.1',MODFILE:server.opts.modfile})
const w=server.world,C=server.constants
function side(){return {spent:0,spawnTicks:0,home:0,stock:0,extra:0,fresh:0,ownFresh:0,harvest:0,net:0,held:0,firstHold:null,firstDelivery:null,ctlAttack:0,truckHits:0,claimHits:0,guardHits:0,lost:0,orders:[]}}
const report={mode,scenario,engine:require('@screeps/engine/package.json').version,duration:+duration,
 fingerprint:require('node:crypto').createHash('sha256').update(['bench.cjs','policy.js','terrain.json','plan.cjs'].map(x=>fs.readFileSync(file(x),'utf8').replaceAll('\r\n','\n')).join('\n')).digest('hex'),us:side(),them:side(),trace:[]}
const sides=new Map(),info=new Map()
let t=0,error
const timer=setTimeout(()=>exit(Error('no progress')),100000)
function exit(e){
 if(e)console.error(t,e.stack||e)
 else{
  const dir=file(+duration===limit?'data':'../scratch')
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,scenario+'-'+mode+'.json'),JSON.stringify(report)+'\n')
  const a=report.us
  console.log(scenario,mode,t,a.net,a.home,a.spent,a.fresh,a.ownFresh,a.held,a.ctlAttack,a.truckHits,a.claimHits,report.them.home)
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
  // Bound search to the west corridor. The outside world is intentionally absent.
  for(let n=0;n<50;n++){
   if(room.endsWith('17'))terrain.set(n,0,'wall')
   if(room.endsWith('16')||room===ours)terrain.set(n,49,'wall')
   if(room===ours||room==='E52N16')terrain.set(49,n,'wall')
   if(room.startsWith('E51'))terrain.set(0,n,'wall')
  }
  await w.setTerrain(room,terrain)
  await w.addRoomObject(room,'terminalNode',...(d.node||{E51N17:[39,44],E52N17:[12,8],E53N17:[46,30]}[room]),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
  await w.addRoomObject(room,'controller',...d.controller,{level:0})
  for(const [x,y] of d.roads)await w.addRoomObject(room,'road',x,y,{hits:5000,hitsMax:5000,nextDecayTime:1000})
  if(room!==west)continue
  for(const [x,y,energy,hits,nextDecayTime] of d.containers)await w.addRoomObject(room,'container',x,y,{store:{energy},storeCapacity:2000,hits,hitsMax:250000,nextDecayTime})
  for(const [x,y,energy,energyCapacity,nextRegenerationTime] of d.sources)await w.addRoomObject(room,'source',x,y,{energy,energyCapacity,nextRegenerationTime})
 }
 for(const room of [ours,rival]){
  const us=room===ours,d=rooms[room],s=us?report.us:report.them
  const cfg={ours:us,queue:orders(mode,guarded,us)}
  const bot=await w.addBot({username:us?'Home':'Opponent',cpu:150,room,x:d.spawn[0],y:d.spawn[1],modules:{main,config:'module.exports='+JSON.stringify(cfg)}})
  const user=bot.id
  sides.set(String(user),s)
  await pubsub.subscribe('user:'+user+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=msg.error})
  await db['rooms.objects'].update({room,type:'controller'},{$set:{level:us?6:7,downgradeTime:90000,safeMode:0}})
  await w.addRoomObject(room,'storage',...d.storage,{user,store:{energy:0},storeCapacity:C.STORAGE_CAPACITY,hits:C.STORAGE_HITS,hitsMax:C.STORAGE_HITS})
  for(const [x,y] of d.extensions)await w.addRoomObject(room,'extension',x,y,{user,store:{energy:50},storeCapacityResource:{energy:50},hits:C.EXTENSION_HITS,hitsMax:C.EXTENSION_HITS})
  if(us)continue
  await db['rooms.objects'].update({room:west,type:'controller'},{$set:{reservation:{user,endTime:187}}})
  for(const [name,x,y,ttl,parts] of [['claim_old',9,16,361,'qqqmmm'],['mine_old',8,34,999,'wwwwwwcmmmmmm']]){
   const body=[...parts].map(c=>({type:({q:'claim',m:'move',w:'work',c:'carry'})[c],hits:100}))
   await w.addRoomObject(west,'creep',x,y,{name,user,body,store:{energy:0},storeCapacity:parts.includes('c')?50:0,hits:body.length*100,hitsMax:body.length*100,spawning:false,ageTime:ttl+1,fatigue:0})
  }
 }
}
// FIFO accounting. The two starting inventories, our mining and the opponent's mining never overlap.
function give(src,dest,n){
 for(const key of ['stock','us','them','extra']){
  const x=Math.min(src[key],n)
  src[key]-=x;dest[key]+=x;n-=x
 }
 // A miner's overflow or death on a container can credit it without EVENT_TRANSFER.
 if(n&&src.type==='container'){dest.extra+=n;n=0}
 assert.equal(n,0,'transfer without inventory')
}
async function run(){
 await w.reset()
 const {db,env}=server.common.storage,obj=db['rooms.objects']
 await env.del(env.keys.ACTIVE_ROOMS)
 await setup()
 await server.start()
 const dead=new Set()
 for(t=1;t<=+duration;t++){
  await server.tick()
  timer.refresh()
  if(error)throw Error(error)
  const [all,logs]=await Promise.all([obj.find({type:{$in:['creep','storage','controller','container','tombstone']}}),Promise.all(Object.keys(rooms).map(r=>env.hget(env.keys.ROOM_EVENT_LOG,r)))])
  for(const o of all){
   const id=String(o._id),s=sides.get(String(o.user))
   if(o.type==='controller'&&o.room===west&&o.reservation){
    const side=sides.get(String(o.reservation.user))
    side.firstHold??=t;side.held++
   }
   if(o.type==='tombstone'&&!dead.has(id)){
    dead.add(id)
    if(o.creepTicksToLive>1&&s)s.lost++
   }
   if(info.has(id)||!['creep','container','storage'].includes(o.type))continue
   info.set(id,{s,name:o.name,type:o.type,extra:0,stock:o.type==='container'?o.store.energy:0,us:0,them:0})
   if(o.type==='creep'&&o.spawning){
    const cost=o.body.reduce((a,b)=>a+C.BODYPART_COST[b.type],0)
    s.spent+=cost;s.spawnTicks+=o.body.length*C.CREEP_SPAWN_TIME;s.orders.push([t,o.name,cost])
    // Isolate west's marginal return. Refill from an external home budget, debit the entire body once.
    for(const [type,energy] of [['spawn',300],['extension',50]])await obj.update({room:o.room,type},{$set:{store:{energy}}},{multi:true})
   }
  }
  for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
   const who=info.get(String(e.objectId)),s=who?.s,d=e.data,to=info.get(String(d?.targetId))
   if(e.event===C.EVENT_HARVEST){s.harvest+=d.amount;who[s===report.us?'us':'them']+=d.amount}
   if(e.event===C.EVENT_TRANSFER){
    give(who,to,d.amount)
    if(to.type==='storage'){
     assert.equal(s,to.s);s.home+=d.amount;s.firstDelivery??=t
     s.stock=to.stock;s.extra=to.extra;s.fresh=to.us+to.them;s.ownFresh=s===report.us?to.us:to.them
    }
   }
   if(e.event===C.EVENT_ATTACK_CONTROLLER)s.ctlAttack++
   if(e.event===C.EVENT_ATTACK&&s&&to?.name){
    if(to.name.startsWith('cart'))s.truckHits++
    else if(to.name.startsWith('claim'))s.claimHits++
    else s.guardHits++
   }
  }
  for(const o of all)if(o.type==='container'||o.type==='creep'){
   const src=info.get(String(o._id))
   const delta=(o.store.energy||0)-src.stock-src.us-src.them-src.extra
   if(o.type==='container'){
    assert(delta>=0,'container transfer not recorded')
    src.extra+=delta
   }else if(delta<0){
    // Overflow and combat losses are not delivered.
    give(src,{stock:0,us:0,them:0,extra:0},-delta)
   }else assert.equal(delta,0,'unknown creep income')
  }
  for(const o of all)if(o.type==='storage'){
   const s=sides.get(String(o.user))
   assert.equal(s.home,o.store.energy)
   assert.equal(s.home,s.stock+s.fresh+s.extra)
   s.net=s.home-s.spent
   s.peak=Math.max(s.peak||0,-s.net)
   if(s.spent&&s.net>=0)s.paid??=t
   if(s.net<0)s.paid=null
  }
  if(t===1)assert.equal([...info.values()].filter(i=>i.type==='container').reduce((a,b)=>a+b.stock,0),3930)
  if(t%100===0||t===+duration){
   const values=s=>[s.home,s.net,s.stock,s.fresh,s.ownFresh,s.held,s.harvest,s.extra]
   report.trace.push([t,values(report.us),values(report.them)])
   if(t%500===0||+duration<limit)console.log(t,report.trace.at(-1).slice(1).map(v=>v.join('/')).join(' '),all.filter(o=>o.type==='creep').map(o=>o.name+'@'+o.room.slice(1,3)+'-'+o.x+','+o.y+':'+o.store.energy).join(' '))
  }
 }
 assert(!fs.readFileSync(path.join(tmp,'logs/engine_processor.log'),'utf8').includes('Error processing room'))
 if(+duration===limit)for(const s of [report.us,report.them])assert.equal(s.orders.length,orders(mode,guarded,s===report.us).length)
 t--
 exit()
}
run().catch(exit)

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {validate,scores}=require('./audit.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
const base={
  liquid:0,spawnEnergy:0,extensionEnergy:0,creepEnergy:0,storageEnergy:0,towerEnergy:0,otherEnergy:0,
  builtValue:0,roadValue:0,extensionValue:0,towerValue:0,storageValue:0,otherBuilt:0,
  creepValue:0,spawningValue:0
}
const roles=['V18.C','V21.A','V10']
const each=f=>roles.map((_,i)=>f(i))

test('Exact half-point totals, threshold ties, and independent third-party condition',()=>{
 const d={
   players:roles.map(version=>({version})),
   cost:[{upgrade:120},{upgrade:109},{upgrade:100}],
   ledger:[{...base},{...base,towerEnergy:1,storageEnergy:5,roadValue:5,creepValue:2,spawningValue:3},{...base}]
 }
 assert.deepEqual(scores(d),{candidate:120,v10:100,third:120,vsV10:true,beatsThird:false,passed:false})
 d.cost[0].upgrade--
 assert(scores(d).passed)
 d.ledger[1].creepValue--
 assert.equal(scores(d).candidate,119.5)
 assert(!scores(d).vsV10)
 assert(!scores(d).passed)
})

// Synthetic, in-memory test vector. No replay files, engine or network needed.
function fixture(){
 const rotation=1,seed=123
 const modules=each(i=>({main:'test'+i}))
 const rooms=Array.from({length:9},(_,i)=>'R'+i)
 const world={seed,rooms,terrain:rooms.map(()=>'0'.repeat(2500)),coords:rooms.map(()=>[[1,1],[3,3]]),controllers:rooms.map(()=>[8,8])}
 const players=each(i=>{
   const version=roles[(i+rotation)%3]
   const build=version==='V10'?'both/open':'21a-4e6bc64fcb'
   return {version,build,room:i,spawn:[20,20],hash:hash(modules[i]),milestones:{}}
 })
 const match=(s,i,v)=>{
   assert.deepEqual([s,i,v],[seed,rotation,'L'])
   return {world,players,candidate:0,modules,sites:[],pressure:false,remoteHash:'remote'}
 }
 const pairs=[[0,1],[1,2],[0,2]].map(([a,b])=>({a,b,first:null,roomTicks:0,nearTicks:0,mineTicks:0,sameTicks:0}))
 const orders=[{tick:240,tag:'raid',target:'R4',name:'screen-240',cost:200}]
 const counterOrders=[{tick:240,tag:'escort',target:'R5',name:'counter-240',cost:600}]
 const switches=[{tick:1,phase:'F'},{tick:6001,phase:'E'}]
 const counter={modes:{wait:20000},shots:0,protected:0,retasks:0,retreats:0}
 const frames=Array.from({length:401},(_,n)=>{
   const tick=n*50||1,born=Number(tick>=240)
   const scores=each(()=>({mode:'economy',alive:0,outside:0,rooms:{},bank:0,harvest:1,upgrades:0,remoteHarvest:0,returned:0,
     attacks:0,reserve:0,hitsTaken:0,reused:0,reassigned:0,partial:0,retreats:0,switches:0}))
   const ledger=each(()=>({...base}))
   const cost=each(i=>({upgrade:0,homeCars:0,remoteCars:0,cars:0,upgraderSpawn:0,spawn:born*[200,0,600][i],
     emptyWork:0,usedWork:0,rangeWork:0,workTicks:0}))
   const flow=each(()=>({harvested:0,delivered:0,transit:0,residual:0,inbound:0,outbound:0,taken:0,poached:0,cargoTicks:0,capacityTicks:0}))
   const account={
     sides:each(i=>({raidCount:i===0?born:0,raidCost:i===0?200*born:0,escortCount:i===2?born:0,escortCost:i===2?600*born:0,
       truckCount:0,truckCost:0,truckDelivered:0,truckReturned:0})),
     combat:each(()=>each(()=>({damage:0,strikes:0,hpLoss:0,lostCost:0,lostCargo:0,removed:0,lethal:0,counters:0,deathEvents:0})))
   }
   return {tick,scores,ledger,cost,flow,account,creeps:[],holders:rooms.map(()=>-1),fleetD:[],choice:{options:[]},
     budget:{},home:{},switchH:{phase:tick>6000?'E':'F'},switchI:{enemy:{mode:'wait'},orders:orders.slice(0,born)}}
 })
 const {ledger,cost,flow,account,scores:final}=frames.at(-1)
 const d={...structuredClone(world),engine:'4.4.3',limit:20000,rotation,map:'open',variant:'L',sites:[],pressure:false,
   remoteHash:'remote',players:players.map((p,i)=>({...p,stats:final[i]})),pairs,orders,counterOrders,counter,
   switches,frames,cost,flow,account,ledger,decisions:{}}
 return {d,run:()=>validate(d,seed,4,match)}
}

test('Seat rotation and complete results with a zero-event Counter are retained',()=>{
 const {run}=fixture()
 assert.equal(run().beatsThird,false)
})
test('Counter orders must reconcile with actual purchases at each snapshot',()=>{
 const {d,run}=fixture()
 d.counterOrders[0].tick=251
 assert.throws(run,/T250 seat 2 escort count/)
})
test('Reject modified actor hash, incomplete strategy clock, spliced frame and unsupported stored credit',()=>{
 const {d,run}=fixture()
 const invalid=(obj,k,x)=>{
   const old=obj[k];obj[k]=x
   assert.throws(run,assert.AssertionError)
   obj[k]=old
 }
 invalid(d.players[1],'hash','0'.repeat(64))
 invalid(d.counter.modes,'wait',19999)
 invalid(d.frames[25],'tick',1201)
 invalid(d.frames[300].ledger[1],'liquid',5)
 invalid(d.frames[301].switchI.enemy,'mode','defend')
 invalid(d,'duel',{orders:[]})
 invalid(d,'variant','Block_none')
})


test('The three published K Block and V10 programs still compile to the same hashes',()=>{
 const old=[
   [717435,'f89adefd38148d2011a7eb371ab41e82fbcb21b78337b778b1dfaed86bffa8e4','47966cbb3a1bb3c4318563c3da639763996e45d486cbaa49eca2cdb7bbad1d59'],
   [506978,'2013c2e0ee43965f2b06bbcca14532cf09deee684fb2d37343968f487c438766','075e5606939aa01d1eb57a6151faf2d3901f8466879bf5d6b4294bb06ef9086c'],
   [673934,'52bfeb9783c3b9dde28f0b6a1a8bdac0a865f3a21f46de7e01e43f32d22f9abe','b0ea2749856b819aa2e8d6e98b48bdf34439d0baa6147acac7f0084146d7b3d0']
 ]
 for(const [rotation,[seed,block,v10]] of old.entries()){
   const r=require('./match.cjs').match(seed,rotation,'L')
   assert.equal(hash(r.modules[r.candidate]),block)
   assert.equal(hash(r.modules[r.players.findIndex(p=>p.version==='V10')]),v10)
 }
})

test('Frozen L draw, home selection, identical economic modules and cyclic seats on both batches',()=>{
 const draw=require('./draw.json'),protocol=require('./protocol.json')
 assert.equal(hash(protocol),'4ee1fad6e808030634476cc808ddd599d982a8c2023a9433110fdb0428649d20')
 assert.equal(protocol.engine,'4.4.3')
 assert.equal(protocol.ticks,20000)
 assert.equal(protocol.maps.length,20)
 assert.deepEqual(draw.seeds,protocol.maps.map(r=>r.seed))
 assert.equal(new Set(draw.seeds).size,20)
 assert.equal(new Set(protocol.maps.map(r=>r.terrain)).size,20)
 const old=require('../k/block.cjs')
 for(const [n,map] of protocol.maps.entries()){
   const {seed,rotation}=map
   assert(!old.seeds.includes(seed))
   assert.equal(rotation,n%3)
   assert.equal(map.batch,Math.floor(n/10)+1)
   const a=old.match(seed,rotation,'Block')
   const j=a.players.findIndex(p=>p.version==='V18.C')
   const other=old.match(seed,(rotation+1)%3,'Block')
   assert.equal(j,other.candidate)
   const b=require('./match.cjs').match(seed,rotation,'L')
   assert.equal(hash(a.world.terrain),map.terrain)
   assert.deepEqual(b.world,a.world)
   assert.deepEqual(a.players.map(p=>[p.version,p.room,p.spawn]),map.starts)
   assert.deepEqual(b.players.map(p=>[p.version,p.room,p.spawn]),map.starts)
   assert.deepEqual(b.modules.map(hash),map.programs)
   for(const i of [0,1,2]){
     if(i!==j)assert.deepEqual(b.modules[i],a.modules[i])
     else {
       const {block,...econ}=b.modules[j]
       const {block:previous,...same}=other.modules[j]
       assert.notEqual(block,previous)
       assert.deepEqual(econ,same)
     }
   }
 }
})

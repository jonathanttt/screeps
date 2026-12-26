'use strict'
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm')
const I=require('./match.cjs'),H=require('../h/rival.cjs')
test('only the candidate program changes on all three original maps; both phases use the WORK gate',()=>{
 for(const [i,seed] of I.seeds.entries()){
   const base=H.match(seed,i,'A2'),k=base.candidate
   for(const v of ['I0','I1','I2','I3','I4','P','C']){
     const r=I.match(seed,i,v)
     assert.deepEqual(r.world.terrain,base.world.terrain)
     assert.deepEqual(r.targets,base.targets)
     assert.equal(r.pressure,true)
     assert.deepEqual(r.players.map(x=>x.spawn),base.players.map(x=>x.spawn))
     for(const [j,p] of r.players.entries()){
       assert.equal(p.hash===base.players[j].hash,k!==j)
       if(j!==k)assert.deepEqual(r.modules[j],base.modules[j])
     }
     const m=r.modules[k]
     for(const n of ['u18remote','he_u18remote']){
       assert.match(m[n],/healthy\('workGate'\)>=10/)
       assert.equal(m[n].includes('function quote('),n==='u18remote'||v!=='I0')
     }
     assert.match(m.main,/\}\)\(2,"W/)
     for(const src of Object.values(m))new vm.Script(src)
   }
 }
})

function fixture(){
 const Memory={v13e:{outposts:{spent:0}},v13eStatus:{ok:true,remote:{target:'W1N2',
   fleetD:[{id:'a',miners:1,goal:1200,capacity:750},{id:'b',miners:1,goal:840,capacity:250}]}}}
 const orders=[]
 const sp={spawning:false,room:{name:'W1N3',energyAvailable:700,energyCapacityAvailable:700},
   spawnCreep(body,name,{memory}){
     orders.push({body,name,memory})
     return this.rc||0
   }}
 const Game={rooms:{},time:3200,spawns:{a:sp},creeps:{}}
 const ctx={Game,Memory,BODYPART_COST:{move:50,attack:80,carry:50},
   MOVE:'move',ATTACK:'attack',RANGED_ATTACK:'ranged',CARRY:'carry',WORK:'work',
   RESOURCE_ENERGY:'energy',FIND_HOSTILE_CREEPS:1,FIND_MY_CREEPS:2,OK:0}
 const run=vm.runInNewContext('('+I.campaign.toString()+')',ctx)
 const act=(v,now=3200)=>{
   Game.time=now
   run(v,['W1N3','W2N4','W3N1'],[{victim:'A',places:['W1N2','W2N2']},{victim:'B',places:['W3N2']}])
   return Memory.v21i
 }
 const foe=(id,owner,cargo,parts)=>({id,owner:{username:owner},store:{energy:cargo},
   getActiveBodyparts:p=>parts.includes(p)?1:0})
 const room=(name,creeps)=>Game.rooms[name]={name,find:()=>creeps}
 return {act,foe,room,sp,orders,Game,Memory}
}
test('paired samples use the same eligibility check and buy a single body with a real logistics assignment',()=>{
 for(const v of ['P','C']){
   const {sp,act,orders,Memory}=fixture()
   assert.equal(act(v,3199).orders.length,0)
   sp.room.energyAvailable=399
   assert.equal(act(v,3200).reason,'energy')
   sp.spawning=true
   sp.room.energyAvailable=400
   assert.equal(act(v,3201).reason,'busy')
   sp.spawning=false
   const s=act(v,3202)
   assert.equal(s.orders[0].tick,3202)
   assert.equal(Memory.v13e.lastSpawn,3202)
   assert.equal(s.orders[0].cost,v==='C'?400:390)
   assert.equal(orders[0].body.length,v==='C'?8:6)
   assert.equal(act(v,6900).reason,'paired-done')
   assert.equal(orders.length,1)
   if(v==='C'){
     assert.equal(orders[0].memory.role,'rc')
     assert.equal(orders[0].memory.remote,true)
     assert.equal(orders[0].memory.line,'b')
     assert.equal(Memory.v13e.outposts.spent,400)
     assert.equal(orders[0].memory.v13e,true)
     assert(orders[0].name.startsWith('v13e-'))
   }else{
     assert.equal(orders[0].memory.victim,'A')
     assert.equal(orders[0].memory.v21i,'raid')
   }
 }
})
test('I2 retries denied orders, pays for one military body per wave and targets only V10',()=>{
 const {sp,act,orders}=fixture()
 sp.rc=-6
 assert.equal(act('I2').orders.length,0)
 sp.rc=0
 assert.equal(act('I2',3201).reason,'raid')
 assert.equal(act('I2',4799).reason,'wave')
 assert.equal(act('I2',4800).orders.length,2)
 assert.equal(orders[2].memory.victim,'A')
})
test('I3 pays for visibility and uses loaded pure carriers without counting a continuous sighting twice',()=>{
 const {act,Game,room,foe}=fixture()
 assert.equal(act('I3',1599).orders.length,0)
 assert.equal(act('I3',1600).orders[0].cost,50)
 Game.creeps.scout={spawning:true,memory:{v21i:'recon'}}
 const a=foe(1,'A',150,['carry'])
 room('W1N2',[a,foe(2,'A',500,['work','carry'])])
 assert.equal(act('I3',3199).seen,150)
 assert.equal(act('I3',3200).reason,'flow')
 const b=foe(3,'B',210,['carry'])
 room('W3N2',[b])
 const s=act('I3',3201)
 assert.equal(s.reason,'raid')
 assert.equal(s.victim,'B')
 assert.equal(s.seen,210)
 Game.rooms={}
 assert.equal(act('I3',4800).seen,0)
 assert.equal(act('I3',4800).reason,'flow')
})
test('I4 prioritizes escort of an active line, otherwise no military spend without observed traffic',()=>{
 const {act,Game,room,foe}=fixture()
 Game.creeps.scout={spawning:true,memory:{v21i:'recon'}}
 Game.creeps.truck={memory:{remote:true,role:'rc',target:'W1N2'}}
 assert.equal(act('I4').reason,'flow')
 room('W1N2',[foe('fighter','B',0,['attack']),foe('truck','A',350,['carry'])])
 const s=act('I4',3201)
 assert.equal(s.reason,'escort')
 assert.equal(s.victim,'B')
 assert.equal(s.orders[0].cost,520)
 assert.equal(s.target,'W1N2')
})
test('a nearby escort engages an attacker while the raider selects the specified working target',()=>{
 for(const [v,tag,id] of [['I4','escort','fighter'],['I2','raid','loaded']]){
   const {act,Game,room,foe}=fixture()
   const enemy=foe('fighter','B',0,['attack'])
   const carrier=foe('loaded','A',100,['carry'])
   const r=room('W1N2',[enemy,carrier])
   let hit
   Game.creeps.fighter={memory:{v21i:tag,victim:'A',target:r.name},room:r,
     pos:{findClosestByRange:units=>units[0],isNearTo:()=>true},attack:t=>hit=t.id}
   act(v,3600)
   assert.equal(hit,id)
 }
})

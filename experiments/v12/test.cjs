'use strict'
const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict')
const {prepare}=require('./plan.cjs')
const {stage}=require('./station.js')
Object.assign(global,{RESOURCE_ENERGY:'energy',FIND_STRUCTURES:1,FIND_DROPPED_RESOURCES:2,
  LOOK_RESOURCES:'resource',STRUCTURE_CONTAINER:'container',OK:0})
class RoomPosition{
 constructor(x,y){this.x=x;this.y=y}
 getRangeTo(p){return Math.max(Math.abs(p.x-this.x),Math.abs(p.y-this.y))}
 isNearTo(p){return this.getRangeTo(p)<=1}
 isEqualTo(p){return !this.getRangeTo(p)}
 inRangeTo(p,n){return this.getRangeTo(p)<=n}
 lookFor(){return []}
}
global.RoomPosition=RoomPosition
let a,b,room,box,plan,piles
beforeEach(()=>{
 global.Memory={}
 piles=[]
 box={structureType:'container',pos:new RoomPosition(14,14),store:{energy:0}}
 room={name:'home',find:k=>k===1?[box]:piles}
 plan={sites:[{x:14,y:14,field:2}],container:true,lines:[2,3]}
 const truck=(name,x,energy)=>({name,room,ticksToLive:1000,pos:new RoomPosition(x,14),
   store:{energy,getFreeCapacity:()=>150-energy},memory:{field:2,out:!!energy}})
 a=truck('a',15,150);b=truck('b',13,0)
})
test('all paired worlds and V10 remote routing are unchanged',()=>{
 for(const seed of [41019,11989,59366]){
   const original=require('../v10/plan.cjs').prepare(seed,'open','both')
   const left=prepare(seed,'open','ground'),right=prepare(seed,'open','container')
   assert.deepEqual(left.world,original.world);assert.deepEqual(right.world,left.world)
   for(const [i,p] of left.players.entries()){
     const orig=original.players[i]
     assert.deepEqual(p.spawn,orig.spawn);assert.equal(p.target,orig.target)
     assert.deepEqual(right.players[i],{...p,container:true})
     const [{x,y,field}]=p.sites
     assert(p.lines.includes(field)&&p.terrain[0][x+y*50]!=='1')
     for(const k of ['flow','transit','hub'])assert.equal(left.modules[i][k],original.modules[i][k])
     for(const k of Object.keys(left.modules[i]))if(k!=='plan')assert.equal(left.modules[i][k],right.modules[i][k])
   }
 }
})
test('work site alone never accepts deposits',()=>{
 room.find=()=>[]
 assert.deepEqual(stage([a,b],plan,room),[a,b])
})
test('no extra truck, long detour or unrelated line is recruited',()=>{
 b.memory.field=1;assert.deepEqual(stage([a,b],plan,room),[a,b])
 b.memory.field=2;b.pos.x=3
 assert.deepEqual(stage([a,b],plan,room),[a,b])
 b.pos.x=13;a.ticksToLive=50
 assert.deepEqual(stage([a,b],plan,room),[a,b])
})
test('inward and outward sides can service container on the same tick',()=>{
 box.store.energy=150
 a.transfer=t=>{assert.equal(t,box);return OK}
 b.withdraw=t=>{assert.equal(t,box);return OK}
 assert.deepEqual(stage([a,b],plan,room),[])
 assert(!a.memory.out&&b.memory.out&&b.memory.relayed)
})
test('failed deposit, relayed cargo and high stock all go straight through',()=>{
 a.transfer=()=>-8
 assert.deepEqual(stage([a,b],plan,room),[a,b])
 assert(a.memory.out)
 a.memory.relayed=true;delete a.transfer
 assert.deepEqual(stage([a,b],plan,room),[a,b])
 a.memory.relayed=false;box.store.energy=450;b.withdraw=()=>OK
 assert.deepEqual(stage([a,b],plan,room),[a])
})
test('ground drop is tracked at actual position and emptied by a different vehicle',()=>{
 plan.container=false
 a.drop=()=>OK;b.memory.field=3
 assert.deepEqual(stage([a,b],plan,room),[b])
 assert.equal(Memory.station.dropped,150)
 a.store.energy=0;b.pos.x=14
 piles.push({pos:a.pos,amount:149,resourceType:'energy'})
 b.pickup=t=>{assert.equal(t,piles[0]);return OK}
 assert.deepEqual(stage([a,b],plan,room),[a])
 assert.equal(Memory.station.picked,149)
})

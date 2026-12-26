'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const {install,review,patrol,monitor,support}=require('./retreat.cjs')
const E='energy'
Object.assign(global,{E,RESOURCE_ENERGY:E,MOVE:'move',CARRY:'carry',WORK:'work',CLAIM:'claim',ATTACK:'attack',
  TOUGH:'tough',FIND_HOSTILE_CREEPS:1,FIND_STRUCTURES:2,FIND_CREEPS:3,FIND_DROPPED_RESOURCES:4,
  FIND_SOURCES:5,TERRAIN_MASK_WALL:1,TERRAIN_MASK_SWAMP:2,CARRY_CAPACITY:50,STRUCTURE_ROAD:'road',OBSTACLE_OBJECT_TYPES:[],
  OK:0,obstacle:()=>false})
class Point{
  constructor(x,y,r='W1N1'){this.x=x;this.y=y;this.roomName=r}
  getRangeTo(o){const p=o.pos||o;return Math.max(Math.abs(p.x-this.x),Math.abs(p.y-this.y))}
  inRangeTo(o,r){return this.getRangeTo(o)<=r}
  findClosestByPath(){return new Point(0,10,'W2N1')}
}
global.RoomPosition=Point
const foe={id:'patrol',owner:{username:'other'},pos:new Point(15,10,'W2N1'),fatigue:0,
  body:[{type:ATTACK,hits:100},{type:MOVE,hits:100}],getActiveBodyparts:()=>1}
function room(name){
 return {name,find:t=>t===1?[foe]:[],controller:{pos:new Point(25,25,name)},getTerrain:()=>({get:()=>0})}
}
function unit(area,x,role='rc'){
 return {room:area,pos:new Point(x,10,area.name),store:{energy:0,getUsedCapacity:()=>0},
   body:[{type:MOVE},{type:role==='rm'?WORK:CARRY}],fatigue:0,memory:{role,target:'W2N1'},
   getActiveBodyparts(t){return this.body.filter(p=>p.type===t).length}}
}
test('only a single basic melee threat enters per-unit control',()=>{
 assert(patrol([foe]))
 for(const f of [[],[foe,foe],[{...foe,owner:{username:'Invader'}}],[{...foe,body:[{type:ATTACK,hits:100,boost:'X'}]}],[{...foe,body:[...foe.body,{type:'ranged_attack'}]}]])assert(!patrol(f))
})
test('speed and path interception affect the threshold',()=>{
 assert.equal(review(9,3,1,18,2,false,0,0),'slow')
 assert.equal(review(9,1,1,6,2,false,0,0),undefined)
 assert.equal(review(9,1,1,6,2,true,0,0),'cutoff')
 assert.equal(review(12,1,1,null,null,false,0,0),'unknown')
 assert.equal(review(5,1,1,3,15,false,1,0),'near')
})
test('one retreats, one continues. Loss of vision does not release the retreating unit',()=>{
 const home=room('W1N1'),area=room('W2N1'),sp={room:home},rooms={W2N1:{}}
 global.Memory={v13eStatus:{}}
 global.Game={rooms:{W2N1:area},time:500,map:{describeExits:()=>({7:home.name})}}
 global.PathFinder={CostMatrix:class{set(){}},search:pos=>({path:Array.from({length:pos.x},(_,i)=>new Point(pos.x-i-1,10,area.name))})}
 const a=unit(area,13),b=unit(area,4)
 const units=[a,b], step=()=>monitor(sp,rooms,units,'W2N1',true,false)
 const x=step()
 assert.equal(x.started,1);assert.equal(x.working,1);assert.equal(a.memory.cDuty,'evacuate')
 assert.equal(b.memory.cDuty,undefined)
 a.room=home; a.store.energy=10
 assert.equal(step().started,0);assert.equal(a.memory.cDuty,'unload')
 a.store.energy=0
 units.pop()
 delete Game.rooms.W2N1
 assert.equal(step().home,1)
 assert.equal(a.memory.cDuty,'park')
 area.find=()=>[];Game.rooms.W2N1=area
 a.memory.returning=true
 assert.equal(step().resumed,1)
 assert.equal(a.memory.withdrawn,undefined)
 assert.equal(a.memory.returning,undefined)
})
test('a returned miner avoids loading squares and harvests at a spare seat',()=>{
 const home=room('W1N1'),sp={pos:new Point(30,15),room:home}
 home.find=t=>t===FIND_SOURCES?[{energy:100,pos:new Point(10,10)}]:[]
 global.Memory={v13e:{cDocks:[9+10*50]}}
 const a=unit(home,9,'rm'),r={harvest:0}
 let dest
 global.walk=(c,p)=>{dest=p}
 a.harvest=()=>OK
 support(a,sp,[],r,{})
 assert(dest&&a.pos.getRangeTo(dest)>0)
 assert.equal(r.harvest,0)
 a.pos=dest;support(a,sp,[],r,{})
 assert.equal(a.memory.cDuty,'harvest')
 assert.equal(r.harvest,1)
})
test('a hauler reuses home piles and transfers, without marking local loads as remote income',()=>{
 const home=room('W1N1'),sp={room:home,pos:new Point(8,10),store:{getFreeCapacity:()=>200}}
 home.find=t=>t===FIND_SOURCES?[{energy:100,pos:new Point(10,10)}]:t===FIND_DROPPED_RESOURCES?[{pos:new Point(10,9),resourceType:E,amount:80}]:[]
 global.Memory={v13e:{}}
 const a=unit(home,9),r={pickup:0,transfer:0}
 a.pickup=a.transfer=()=>OK
 support(a,sp,[],r,{})
 assert.equal(r.pickup,1)
 a.store.energy=50
 Object.assign(global,{FIND_MY_STRUCTURES:9})
 support(a,sp,[],r,{})
 assert.equal(r.transfer,1)
 assert.equal(a.memory.arrived,undefined)
})
test('composition with the actual economy, double line, and C compiler',()=>{
 const modules=require('../build.cjs').compile('W1N1').modules
 require('../b/policy.cjs').install(modules,'C')
 require('../b/dual.cjs').install(modules)
 require('./economy.cjs').install(modules)
 install(modules)
 for(const code of Object.values(modules))new Function(code)
 assert(modules.u18remote.includes('monitor(sp,rooms,units,target,open,recall)'))
 assert.throws(()=>install(modules),/hook drift/)
})

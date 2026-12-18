'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fleet=require('./fleet.js')
const relay=require('./relay.js')
const {install}=require('./install.cjs')

const room={name:'W1N1'}
const pos=(x,y=20)=>({
  x,y,roomName:room.name,
  getRangeTo(o){const p=o.pos||o;return Math.max(Math.abs(p.x-x),Math.abs(p.y-y))},
  inRangeTo(o,d){return this.getRangeTo(o)<=d},isNearTo(o){return this.inRangeTo(o,1)},
})
const truck=(x,n)=>({
  pos:pos(x),memory:{field:0,out:n>0},store:{energy:n,getFreeCapacity:()=>300-n},
  room,ticksToLive:900,transfer:()=>0
})
function setup(){
  Object.assign(global,{Game:{time:100},Memory:{},RESOURCE_ENERGY:'energy',WORK:'work',OK:0})
  const a=truck(22,250),b=truck(21,0),u=truck(9,0)
  u.getActiveBodyparts=()=>5
  const f={i:0,bay:pos(45),delivery:38}
  const calls=[]
  const stage=()=>relay.stage([a,b],[u],{pos:pos(7)},[f],
    t=>calls.push(t),t=>calls.push(t))
  return {a,b,u,f,calls,stage}
}
test('no route changes on short maps',()=>{
  const bot=install({adaptive:'v13',scale:'v13'},{steps:[0,0,0,0,25]})
  assert.equal(bot.adaptive,'v13')
  assert.equal(bot.scale,'v13')
})
test('fleet rises with a mine waiting for pickup, and tapers under recurring queues',()=>{
  const {a,b,f}=setup()
  const flow={f,team:[{}],src:{room},loaders:[],stored:50}
  for(let i=0;i<960;i++)fleet.observe([flow],[])
  assert.equal(fleet.goal(f,18,10),24)
  a.pos=pos(45);a.memory.out=false;a.store.energy=0;b.pos=pos(46)
  flow.loaders=[a,b];flow.stored=0
  for(let i=0;i<1440;i++)fleet.observe([flow],flow.loaders)
  assert.equal(fleet.goal(f,18,10),12)
  assert.equal(fleet.goal(f,6,10),6)
  assert.equal(fleet.bodySize(2),4)
  assert.equal(fleet.bodySize(5),6)
})
test('a round trip ends once at the same mine, excluding subsequent loading time',()=>{
  const {a,f}=setup()
  const flow={f,team:[{}],src:{room},loaders:[],stored:0}
  fleet.observe([flow],[a])
  a.memory.out=false;a.pos=pos(45);a.store.energy=0;flow.loaders=[a]
  Game.time+=72
  fleet.observe([flow],[a])
  Game.time+=30
  fleet.observe([flow],[a])
  assert.equal(Memory.fleet14[0].cycle,72)
  assert.equal(Memory.fleet14[0].trips,1)
  a.memory.tripStart=100;a.memory.tripLine=1
  fleet.observe([flow],[a])
  assert.equal(Memory.fleet14[0].trips,1)
})
test('only real-time handoffs that advance a load to a hungry worker qualify',()=>{
  const {a,b,u,stage,calls}=setup()
  u.store.energy=90
  assert.equal(stage(),undefined)
  u.store.energy=0;b.pos=pos(23)
  assert.equal(stage(),undefined)
  b.pos=pos(21);b.memory.field=1
  assert.equal(stage(),undefined)
  b.memory.field=0;b.fatigue=1
  assert.equal(stage(),undefined)
  b.fatigue=0;a.transfer=()=>-6
  assert.equal(stage(),undefined)
  assert.deepEqual(calls,[])
  a.transfer=()=>0
  assert.equal(stage(),b)
  assert.deepEqual(calls,[a,b])
  assert.equal(a.memory.out,false)
  assert.equal(b.memory.out,true)
  assert.equal(b.memory.relayed14,true)
  assert.equal(Memory.relays,1)
  assert.equal(Memory.relayEnergy,250)
})
test('low-use station expires and can move to another active crossing',()=>{
  const {a,b,stage}=setup()
  assert.equal(stage(),b)
  a.memory.out=true;b.memory.out=false
  Game.time+=600
  assert.equal(stage(),undefined)
  assert.deepEqual(Memory.station14.avoid,[22,20])
  a.pos=pos(28);b.pos=pos(27)
  assert.equal(stage(),b)
  assert.equal(Memory.station14.x,28)
})

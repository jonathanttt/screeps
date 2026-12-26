'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {runInNewContext}=require('node:vm')
const {prepare}=require('./plan.cjs')

// Use the actual assembled modules and a small stub of the room and game clock.
function sandbox(){
  const modules=prepare(41019,'open','v13steady').modules[0],cache={}
  class RoomPosition{constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}}
  const Game={time:5000,creeps:{scout:{memory:{scout:true}}}},Memory={}
  function load(name){
    if(cache[name])return cache[name]
    const module={exports:{}}
    const expose=name==='adaptive'?'\nmodule.exports={request}':name==='infra'?'\nmodule.exports={service}':''
    runInNewContext(modules[name]+expose,{module,exports:module.exports,require:load,RoomPosition,Game,Memory,
      BODYPART_COST:{work:100,carry:50,move:50},RESOURCE_ENERGY:'energy',WORK:'work',CARRY:'carry',MOVE:'move',OK:0},
      {filename:name+'.js'})
    return cache[name]=module.exports
  }
  return {Game,load}
}

test('an expired or visibly neutral remote no longer counts as reserved',()=>{
  const {Game,load}=sandbox(),{reservedRemote}=load('scale')
  const sp={owner:{username:'West'}}
  const intel={reservation:'West',expires:5001,blocked:false}
  assert.equal(reservedRemote(intel,sp),true)
  Game.time=5001
  assert.equal(reservedRemote(intel,sp),false)
  assert.equal(reservedRemote({...intel,expires:5010},sp),true)
  assert.equal(reservedRemote({reservation:null,expires:0,blocked:false},sp),false)
  assert.equal(reservedRemote({...intel,reservation:'East',blocked:true,expires:5010},sp),false)
})

test('a full Spawn still requests energy for empty Extensions during RCL 3 transition',()=>{
  const {load}=sandbox(),{request}=load('adaptive')
  const room={energyCapacityAvailable:550,energyAvailable:300,controller:{level:3}}
  const sp={room,spawning:{},store:{energy:300,getFreeCapacity:()=>0}}
  assert.equal(request([],sp,0,null,null),250)
  room.energyAvailable=550
  assert.equal(request([],sp,0,null,null),0)
  room.controller.level=2
  room.energyAvailable=300
  assert.equal(request([],sp,0,null,null),0)
})

test('builders can draw below 700 capacity and wait only for a pending high-tier refill',()=>{
  const {load}=sandbox(),{service}=load('infra')
  let calls=0
  const sp={store:{energy:300,getFreeCapacity:()=>0},room:{controller:{level:3},energyCapacityAvailable:650,energyAvailable:300}}
  const worker={store:{energy:0,getFreeCapacity:()=>50,getCapacity:()=>50},pos:{isNearTo:()=>true},
    withdraw(target,resource,n){assert.equal(target,sp);assert.equal(resource,'energy');assert.equal(n,50);calls++;return -4}}
  const attempt=()=>service(worker,{progressTotal:3000},sp,{})
  attempt()
  assert.equal(calls,1)
  sp.room.energyCapacityAvailable=700
  attempt()
  assert.equal(calls,1)
  sp.room.energyAvailable=700
  attempt()
  assert.equal(calls,2)
})

test('the distance policy preserves short-route modules and switches only on the longer route',()=>{
  for(const seed of [11989,41019,59366]){
    const range=prepare(seed,'open','v13range')
    const steady=prepare(seed,'open','v13steady')
    for(const [i,p] of range.players.entries()){
      const m=range.modules[i]
      if(p.steps[4]<=25)assert.deepEqual(m,steady.modules[i])
      else{
        assert(m.infra.includes('sp.room.energyCapacityAvailable<650'))
        assert(m.scale.includes('if(level<3||cap<650)return null'))
        assert(m.adaptive.includes('Memory.forceDelivery'))
        assert(m.adaptive.includes("require('delivery').dispatch"))
      }
    }
  }
})

test('long routes switch to reserved deliveries only after a full regeneration cycle without progress',()=>{
  const src=prepare(59366,'open','v13range').modules[0].adaptive
  const block=src.match(/  if\(controller.level>=3\)\{[\s\S]*?Memory\.forceDelivery=true\n  }/)
  assert(block)
  const controller={level:3,progress:1000},Game={time:5001},Memory={}
  const step=time=>{
    Game.time=time
    runInNewContext(block[0],{Game,Memory,controller,ENERGY_REGEN_TIME:300})
  }
  step(5001)
  step(5300)
  assert(!Memory.forceDelivery)
  controller.progress++
  step(5301)
  step(5600)
  assert(!Memory.forceDelivery)
  step(5601)
  assert(Memory.forceDelivery)
})

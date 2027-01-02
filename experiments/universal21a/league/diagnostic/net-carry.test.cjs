'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {observe,adjust}=require('./net-carry.js')
function fixture(){
  Object.assign(global,{Game:{time:0},Memory:{},EVENT_TRANSFER:12,RESOURCE_ENERGY:'energy'})
  const receipt=(n=10)=>({event:12,objectId:'miner',data:{resourceType:'energy',targetId:'home',amount:n}})
  const f={i:0,j:0,delivery:32,pos:{}},miner={id:'miner',pos:{isNearTo:()=>true}}
  const flow={f,team:[miner],stored:5}
  const sp={id:'home',room:{energyCapacityAvailable:400}}
  function step(events=[receipt()],paused=false,piles=[]){
    Game.time++
    sp.room.getEventLog=()=>events
    observe(sp,[flow],piles,paused)
    observe(sp,[flow],piles,paused)
    return adjust(f,16,true)
  }
  return {sp,f,receipt,flow,step}
}
test('only verified miner transfers to this spawn count, one sample per tick',()=>{
  const {receipt,step}=fixture()
  step()
  const other=receipt();other.data.targetId='other'
  const mineral=receipt();mineral.data.resourceType='O'
  step([other,mineral,{...receipt(),objectId:'hauler'},{...receipt(),event:5},receipt(8)])
  assert.equal(Memory.directFlow.lines[0].credited,8)
  assert.equal(Memory.directFlow.samples,2)
})
test('wait for a window, bound credits to one truck, leave bootstrap and other lines intact',()=>{
  const {f,step}=fixture()
  for(let i=0;i<150;i++)assert.equal(step(),16)
  assert.equal(step(),10)
  assert.equal(adjust(f,10),6)
  assert.equal(adjust(f,5),5)
  assert.equal(adjust({...f,i:1},16),16)
  assert.equal(adjust({...f,j:1},16),16)
  assert.equal(Memory.directFlow.lines[0].queueTicks,1)
  assert.equal(Memory.directFlow.lines[0].firstQueue,151)
  for(let i=0;i<175;i++)step([])
  assert.equal(adjust(f,16),16)
  assert.equal(Memory.directFlow.lines[0].total,0)
})
test('protect pickup on spill, pause, low capacity, missing miners and tick gaps',()=>{
  const {flow,sp,step}=fixture()
  for(let i=0;i<175;i++)step()
  assert.equal(step(),10)
  assert.equal(step([],true),16)
  assert.equal(step([],false,[{amount:100,pos:{isNearTo:()=>true}}]),16)
  flow.stored=100
  assert.equal(step(),16)
  flow.stored=0
  sp.room.energyCapacityAvailable=350
  assert.equal(step(),16)
  sp.room.energyCapacityAvailable=400
  const team=flow.team
  flow.team=[]
  assert.equal(step(),16)
  flow.team=team
  assert.equal(step(),10)
  Game.time++
  assert.equal(step(),16)
})

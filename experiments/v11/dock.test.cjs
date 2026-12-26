'use strict'
const {test,beforeEach}=require('node:test')
const assert=require('node:assert/strict')
const {select,monitor}=require('./dock.js')
global.RESOURCE_ENERGY='energy'
beforeEach(()=>{global.Memory={};global.Game={time:28500}})
function point(x,y){
  return {x,y,getRangeTo(p){return Math.max(Math.abs(x-p.x),Math.abs(y-p.y))},
    isNearTo(c){return this.getRangeTo(c.pos)<=1}}
}
function unit(x,y,energy=0){
  return {pos:point(x,y),store:{energy,getFreeCapacity(){return 150-this.energy}},memory:{}}
}
function observe(t,energy,step=1){
  Game.time+=step
  t.store.energy=energy
  return monitor(t)
}

// V10 flow-only, 41019-open, East W1N1, local source 0 (16,23).
// Each fixture is an independent snapshot. Only m0 and c0 are included.
// d-28106 occupies the nominal bay in all 21 regular samples T28500..29500.
// Dots do not encode loader eligibility, transfer intents or queue counters.
const bay=point(16,21)
const snapshots=[
  [28500,[[13,23],[14,22],[16,20]],14,22,48],
  [29000,[[14,22],[16,20],[15,20]],14,22,48],
  [29500,[[16,20],[15,20],[15,21]],15,21,96]
]
for(const [time,points,x,y,reachable] of snapshots){
  test('41019 East T'+time+' chooses reachable m0 cargo despite blocked bay and c0 order',()=>{
    const miners=[15,16,17].map(x=>unit(x,22,48))
    // V10 sorts by distance. Test every ordering, including equal-distance ties.
    for(const first of points)for(const second of points)if(first!==second){
      const local=[first,second,points.find(p=>p!==first&&p!==second)].map(([a,b])=>unit(a,b))
      const chosen=select(local,miners,bay)
      assert.deepEqual([chosen.pos.x,chosen.pos.y],[x,y])
      assert.equal(miners.filter(m=>m.pos.isNearTo(chosen)).reduce((sum,m)=>sum+m.store.energy,0),reachable)
    }
  })
}
test('empty queue, full haulers and bounded wait bonus',()=>{
  const full=unit(16,21,150),open=unit(14,22),miner=unit(15,22,48)
  assert.equal(select([],[],bay),undefined)
  assert.equal(select([full],[miner],bay),undefined)
  for(let n=0;n<30;n++)assert.equal(select([full,open],[miner],bay),open)
  assert.equal(full.memory.queue,12)
  assert.equal(open.memory.queue,0)
})
test('progress resets a five-interval stall, then exactly 50 may depart after six unchanged intervals',()=>{
  const t=unit(16,20,48)
  assert.equal(monitor(t),false)
  for(let k=1;k<=5;k++)assert.equal(observe(t,48),false)
  assert.equal(observe(t,50),false)
  assert.equal(Memory.dockLoads,1)
  assert.equal(t.memory.idle,0)
  for(let k=1;k<=5;k++)assert.equal(observe(t,50),false)
  assert.equal(observe(t,50),true)
  assert.equal(t.memory.out,true)
  assert.equal(t.memory.idle,0)
})
test('a missed selection interrupts the timeout and cannot be counted as a load',()=>{
  const t=unit(15,21,50)
  monitor(t)
  for(let k=0;k<5;k++)observe(t,50)
  assert.equal(observe(t,98,2),false)
  assert.equal(t.memory.idle,0)
  assert.equal(Memory.dockLoads,undefined)
  assert.equal(observe(t,50),false)
  assert.equal(Memory.dockLoads,undefined)
})
test('document the unresolved case: no adjacent truck, or just one 48-energy handoff',()=>{
  for(const n of [0,48,49]){
    const t=unit(16,20,n)
    const miner=unit(16,22,48)
    for(let k=0;k<16;k++){
      assert.equal(select([t],[miner],bay),t)
      assert.equal(miner.pos.isNearTo(t),false)
      assert.equal(observe(t,n),false)
    }
    assert.ok(!t.memory.out)
    assert.ok(t.memory.idle>=6)
  }
})

test('isolated partial-load trial: 48 leaves at six idle ticks, empty stays',()=>{
 const {prepare}=require('./plan.cjs')
 const v=prepare(41019,'open','v11partial').modules[0]
 const base=prepare(41019,'open','v11').modules[0]
 assert.deepEqual({...v,dock:base.dock},base)
 const m={exports:{}}
 new Function('module',v.dock)(m)
 for(const energy of [0,48,49,50]){
   const t=unit(14,22,energy)
   for(let i=0;i<=6;i++){
     Game.time++
     assert.equal(m.exports.monitor(t),i===6&&energy>0)
   }
 }
})

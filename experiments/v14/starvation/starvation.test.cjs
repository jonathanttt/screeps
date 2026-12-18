'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const path=require('node:path')
const fs=require('node:fs')
const {install}=require('./starvation.cjs')

function pos(x,y) {
  return {x,y,roomName:'E1N1',
    inRangeTo(obj,r) {const p=obj.pos||obj;return Math.max(Math.abs(x-p.x),Math.abs(y-p.y))<=r},
    isEqualTo(p) {return x===p.x&&y===p.y}
  }
}
function example(level=3) {
  const Memory={}
  const globals={module:{exports:{}},RESOURCE_ENERGY:'energy',WORK:'work',Memory,OK:0}
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'starvation.js'),'utf8'),globals)
  const room={name:'E1N1'}, controller={level,room,pos:pos(10,10)}, sp={pos:pos(32,32)}
  const bays=[pos(7,10),pos(13,10)], seats=[{bay:0},{bay:1}]
  const workers=seats.map(({bay},slot)=>({
    pos:pos(bays[bay].x,11),memory:{slot},store:{energy:0},
    getActiveBodyparts(){return slot===0?5:1}
  }))
  const truck=(x,y,dock)=>({pos:pos(x,y),room,memory:{dock,out:true},store:{energy:150}})
  const plan=(trucks=[],stores=[])=>globals.module.exports.plan({workers,trucks,bays,seats,stores,controller})
  return {plan,truck,sp,bays,workers,Memory}
}

test('equal-distance docks prioritize projected outage, then account for a newly assigned truck',()=>{
  const {plan,truck}=example()
  const f=plan([],[{amount:100},{amount:30}])
  assert.equal(f.assign(truck(10,18)),0) // 20 vs 30 ticks of work
  assert.equal(f.assign(truck(10,18)),1) // 50 vs 30
})
test('incoming cargo counts only when close enough and not routed back to spawn',()=>{
  const {plan,truck}=example()
  const near=truck(7,12,0), late=truck(35,35,0)
  const stores=[{amount:0},{amount:15}]
  assert.equal(plan([near],stores).assign(truck(10,15)),1)
  assert.equal(plan([late],stores).assign(truck(10,15)),0)
  const f=plan([near],stores)
  f.divert(near)
  assert.equal(f.assign(truck(10,15)),0)
})
test('urgent last-mile shipment is protected except during opening or a committed refill',()=>{
  const {plan,truck,sp,Memory}=example()
  const t=truck(7,15,0)
  const f=plan([t])
  assert.equal(f.urgent(t,sp),true)
  assert.equal(f.urgent(truck(7,27,0),sp),false)
  assert.equal(f.urgent(t,{pos:pos(7,16)}),false)
  t.memory.refill='extension'
  assert.equal(f.urgent(t,sp),false)
  assert.equal(Memory.starvation.priorityTrips,1)
  const early=example(2)
  assert.equal(early.plan().urgent(early.truck(7,15,0),early.sp),false)
})
test('only count workers in controller range and successful unloads on the bay',()=>{
  const {plan,truck,bays,workers,Memory}=example()
  workers[1].pos=pos(28,30)
  const f=plan(), t=truck(7,10,0)
  assert.equal(Memory.starvation.stationTicks,1)
  assert.equal(Memory.starvation.dryTicks,1)
  t.drop=()=>-1
  assert.equal(f.unload(t,bays[0]),false)
  t.drop=()=>0
  assert.equal(f.unload(t,bays[1]),false)
  assert.equal(f.unload(t,bays[0]),true)
  assert.equal(Memory.starvation.drops,1)
})
test('V13range upgrade converts both short and long routes, rejects drift',()=>{
  const v13=require('../../v13/plan.cjs')
  for(const seed of [150609,151796]) {
    const game=v13.prepare(seed,'open','v13range')
    for(const bot of game.modules) {
      install(bot)
      new vm.Script(bot.adaptive)
      new vm.Script(bot.starvation)
      assert.throws(()=>install(bot),/starvation hook/)
    }
  }
})

'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {allow,extension,forecast}=require('./policy.js')
function setup(){
  Object.assign(global,{FIND_HOSTILE_CREEPS:'threat',FIND_HOSTILE_STRUCTURES:'enemy',
    FIND_SOURCES:'sources',FIND_MY_SPAWNS:'spawns',FIND_MY_CONSTRUCTION_SITES:'sites',
    STRUCTURE_EXTENSION:'extension'})
  const plan={home:'A',room:'B',x:20,y:22}
  const pilot={pilotPaid:1850,delivered:0}
  const h={controller:{my:true,owner:{username:'us'}},storage:{store:{energy:3000}},energyCapacityAvailable:700}
  const t={name:'B',controller:{my:false},sources:[12,19].map(n=>({pos:{getRangeTo:()=>n}})),
    find(key){return this[key]||[]}}
  global.Memory={v13e:{outposts:{rooms:{B:pilot}}},v13eStatus:{tick:100,ok:true}}
  global.Game={time:100,rooms:{A:h,B:t},gcl:{level:2}}
  const advance=n=>{Game.time+=n;Memory.v13eStatus.tick=Game.time}
  assert.equal(allow(plan),false)
  const b=Memory.colonyPolicy.B
  assert.equal(b.reason,'receipts')
  advance(720)
  pilot.lastUnload=Game.time
  pilot.delivered=2200
  return {plan,pilot,h,t,b,advance}
}
test('claim requires available GCL, no other owner and recent paid receipts',()=>{
  const {plan,pilot,t,b,advance}=setup()
  assert.equal(allow({...plan,otherRooms:1}),false)
  assert.equal(b.reason,'gcl')
  t.controller.reservation={username:'not-us'}
  assert.equal(allow(plan),false)
  assert.equal(b.reason,'foreign')
  t.controller.reservation.username='us'
  assert.ok(allow(plan))
  assert.ok(b.forecast.net>0)
  assert.ok(b.forecast.breakEven<33000)
  advance(401)
  assert.equal(allow(plan),false)
  assert.equal(b.reason,'receipts')
  pilot.lastUnload=Game.time
  pilot.delivered=1849
  assert.equal(allow(plan),false)
})
test('support persists after ownership consumes the GCL slot and blocks old pilot',()=>{
  const {plan,h,t,b,pilot}=setup()
  h.storage.store.energy=2000
  assert.equal(allow(plan),false)
  assert.equal(b.reason,'startup')
  t.controller.my=true
  pilot.blocked='owned'
  assert.ok(allow(plan))
  assert.equal(b.decision,'support')
  h.storage.store.energy=1799
  assert.equal(allow(plan),false)
  h.storage.store.energy=2000
  Memory.invest={paid:9750}
  assert.equal(allow(plan),false)
  assert.equal(b.reason,'limit')
  t.spawns=[{}]
  assert.equal(allow(plan),false)
  assert.equal(b.decision,'local')
})
test('sightings trigger a cooldown, wartime and stale parent data block investment',()=>{
  const {plan,t,advance}=setup()
  t.threat=[{}]
  assert.equal(allow(plan),false)
  t.threat=[]
  advance(99)
  assert.equal(allow(plan),false)
  advance(1)
  assert.ok(allow(plan))
  Memory.v13eStatus.wartime={blockRemote:true}
  assert.equal(allow(plan),false)
  Game.time++
  delete Memory.v13eStatus.wartime
  assert.equal(allow(plan),false)
})
test('favorable trial and distant sources can each favor retaining the outpost',()=>{
  const {plan,pilot,t,b}=setup()
  assert.ok(forecast(1850,2200,720,31).net>0)
  pilot.delivered=3600
  assert.equal(allow(plan),false)
  assert.equal(b.reason,'payback')
  pilot.delivered=2200
  t.sources[0].pos.getRangeTo=()=>55
  assert.equal(allow(plan),false)
  assert.equal(b.reason,'payback')
})
test('extend only with spare demand and sustained throughput, then finish safely',()=>{
  const {advance,t,b}=setup()
  t.energyCapacityAvailable=300
  const ctrl=t.controller={my:true,progress:10,level:2,ticksToDowngrade:9000}
  const ready=['drill','drill','truck','truck','truck','truck','use','use','use','use']
    .map(job=>({memory:{job},ticksToLive:850}))
  const vote=()=>extension(t,ready,[{},{}])
  assert.equal(vote(),false)
  for(const [rate,yes] of [[0,false],[4,true],[7,false]]){
    advance(250)
    ctrl.progress+=250*rate
    assert.equal(vote(),yes)
    assert.equal(b.extension.rate,rate)
  }
  t.sites=[{structureType:'extension'}]
  assert.ok(vote())
  ctrl.ticksToDowngrade=1300
  assert.equal(vote(),false)
  ctrl.ticksToDowngrade=9000
  t.energyCapacityAvailable=350
  assert.equal(vote(),false)
})

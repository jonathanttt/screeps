'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {evaluate,level,observations,offset}=require('./colony.cjs')

// Synthetic input. No old public observation is fresh enough to launch.
function scenario() {
  const route=['E1N1','E1N2','E2N2','E2N3']
  const rooms=Object.fromEntries(route.slice(1).map(name=>[name,{
    owner:'none',reservation:'none',controller:true,sources:2,fresh:true
  }]))
  return {route,rooms,gclPoints:2653120,owned:1,
    flight:{verified:true,stepCount:132,claimTicks:178,convoyTicks:212},
    cpu:{spare:8,additional:5},
    budget:{capacity:700,pioneers:1200,escort:600,other:50,liquid:9500,reserve:7000,
      buildRate:5,delivered:18,uptime:0.8,upkeep:3,displaced:1,launchTicks:110,maxPayback:5000}}
}

test('GCL account-wide slots use total points rather than the current level progress bar',()=>{
  assert.equal(level(999999),1)
  assert.equal(level(1000000),2)
  assert.equal(level(2653120),2)
  assert.equal(level(5278032),3)
  assert.equal(evaluate({...scenario(),owned:2}).status,'blocked')
  assert.equal(evaluate({...scenario(),gclPoints:null}).status,'survey')
})

test('payback charges the first spawn once via net construction time and preserves the home reserve',()=>{
  const s=scenario(), before=JSON.stringify(s), r=evaluate(s)
  assert.equal(r.status,'candidate')
  assert.equal(r.stepCount,132)
  assert.equal(r.finance.capital,2500)
  assert.equal(r.finance.buildTicks,3000)
  assert.equal(r.finance.payback,110+212+3000+Math.ceil(2500/10.4))
  assert.equal(JSON.stringify(s),before)
  s.budget.liquid--
  assert.deepEqual(evaluate(s).hold,['reserve'])
  s.budget.liquid++
  s.budget.capacity=600
  assert.deepEqual(evaluate(s).hold,['claim-body'])
})

test('negative margin and slow construction fail independently',()=>{
  const s=scenario()
  s.budget.displaced=12
  assert.deepEqual(evaluate(s).hold,['nonpositive'])
  s.budget.displaced=1
  s.budget.buildRate=2
  assert.deepEqual(evaluate(s).hold,['payback'])
  s.budget.maxPayback=null
  assert.equal(evaluate(s).status,'survey')
})

test('missing CPU or route measurements only justify scouting',()=>{
  const s=scenario()
  assert.deepEqual(evaluate({...s,cpu:{}}).survey,['cpu'])
  assert.equal(evaluate({...s,cpu:{}}).status,'survey')
  assert.equal(evaluate({...s,cpu:{additional:7,spare:6}}).status,'hold')
  s.flight.verified=false
  assert.equal(evaluate(s).finance,null)
  s.flight={verified:true,stepCount:110,claimTicks:600,convoyTicks:625}
  assert.deepEqual(evaluate(s).blocked,['claim-expired'])
  s.flight.claimTicks=95
  assert.equal(evaluate(s).status,'survey')
})

test('exclude owned rooms along the entire route, including a blocked destination',()=>{
  for (const name of ['E1N2','E2N2','E2N3']) {
    const s=scenario()
    s.rooms[name].owner='other'
    assert.deepEqual(evaluate(s).blocked,['owned:'+name])
  }
  const s=scenario()
  s.rooms.E2N3.sources=1
  assert.equal(evaluate(s).status,'blocked')
  s.rooms.E2N3.sources=2
  s.rooms.E2N3.fresh=false
  assert.equal(evaluate(s).status,'survey')
})

test('foreign reservations require verified transit and prohibit claiming the destination',()=>{
  const s=scenario()
  s.rooms.E1N2.reservation='other'
  assert.deepEqual(evaluate(s).survey,['transit:E1N2'])
  s.rooms.E1N2.safePassage=true
  assert.equal(evaluate(s).status,'candidate')
  s.rooms.E2N3.reservation='other'
  assert.deepEqual(evaluate(s).blocked,['reserved:E2N3'])
  s.rooms.E2N3.reservation='self'
  s.rooms.E1N2.armed=true
  assert.equal(evaluate(s).status,'hold')
})

test('forbid keeper corridors even when enemy TTL is unknown and reject diagonal room jumps',()=>{
  const s=scenario()
  assert(evaluate({...s,route:['E1N1','E2N2','E2N3']}).blocked.includes('not-adjacent:E2N2'))
  assert(evaluate({...s,route:['E3N4','E4N4','E4N3']}).blocked.includes('keeper:E4N4'))
  s.rooms.E1N2.keeper=true
  assert.deepEqual(evaluate(s).blocked,['keeper:E1N2'])
  assert.equal(offset('E0N0',-1,-1),'W0S0')
})

test('historical public sample contains no free dual-source room',()=>{
  const rows=observations()
  assert.equal(new Set(rows.map(r=>r.room)).size,6)
  assert.equal(rows.filter(r=>r.rcl>0).length,5)
  assert.equal(rows.filter(r=>r.sources===2).length,4)
  assert.equal(rows.filter(r=>r.freeDual).length,0)
})

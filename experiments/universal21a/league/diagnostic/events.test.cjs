'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {collect,counters,builders,approval}=require('./events.cjs')
const plan=require('./plan.json')

test('One vote per slice, candidate at home, [5000,10000)',()=>{
  const loaded=[1,5,3,4,'b',50],empty=[1,5,3,4,'b',0]
  const frames=Array.from({length:101},(_,i)=>({tick:5000+50*i,creeps:[]}))
  frames[0].creeps=[empty,loaded,loaded]
  frames[1].creeps=[empty,[0,5,3,4,'b',50],[1,4,3,4,'b',50],[1,5,3,4,'u',50]]
  frames[100].creeps=[loaded]
  assert.deepEqual(builders(frames,1,5,5000,10000),
    {samples:100,present:2,carrying:1,carryingPct:1,whenPresentPct:50})
  assert.equal(builders(frames,1,5,8000,10000).whenPresentPct,null)
  assert.throws(()=>builders(frames.slice(1),1,5,5000,10000))
})
test('Waivers and notFull do not record their overlap',()=>{
  const early={builder:{notFull:5},waived:3,rescueShots:2,blocked:0}
  const late={builder:{notFull:2},rescueShots:5,blocked:4}
  assert.deepEqual(counters([early,late]),
    {originalNotFull:7,waived:3,minGateBlocked:null,rescueShots:7,escortRejected:4})
  assert.equal(counters([late]).minGateBlocked,2)
  assert.equal(counters([{...early,builder:{}},late]).minGateBlocked,2)
})
test('Cumulative global terms, urgent brake override and independent line budget',()=>{
  const b={cost:200,recent:300,cap:500,exposed:true,premium:200,global:1300,
    braking:false,urgent:true,paid:400,receipts:0,allowance:600,reject:false}
  assert.equal(approval(b,true).budgetRule,'cap')
  assert.equal(approval({...b,recent:900},true).budgetRule,'exposed')
  assert.equal(approval({...b,recent:1100},true).budgetRule,'premium')
  assert.throws(()=>approval({...b,recent:1101},false))
  assert.throws(()=>approval({...b,paid:401},true))
  assert.throws(()=>approval({...b,braking:true},true))
  const legacy=approval({...b,braking:true,paid:401},false)
  assert(legacy.brakeOverride&&legacy.overLine)
})
test('No fabricated metrics for missing matches',()=>{
  const {rows}=collect(__filename)
  assert.deepEqual(rows,plan.map(j=>({name:j.versions[0],status:'missing'})))
})
test('Available frozen replays reconcile funded escorts and censored recoveries',t=>{
  const {rows}=collect()
  const done=rows.filter(r=>r.status==='complete')
  if(!done.length)return t.skip('No completed diagnostic matches locally')
  for(const row of done){
    const {events,all,pressure,late}=row
    assert.equal(row.t1000.tick,1000)
    assert.equal(events.escorts.length,all.escorts)
    assert.equal(events.checkpoints.length,201)
    assert.equal(events.checkpoints.at(-1).delivered,all.delivered)
    assert.equal(pressure.builders.samples,100)
    assert.equal(late.builders.samples,40)
    for(const w of [pressure,late]){
      const attacks=events.episodes.filter(e=>e.tick>w.from&&e.tick<=w.to)
      assert.equal(w.unrecovered,attacks.filter(e=>e.credit==null).length)
      assert.equal(w.recovered+w.unrecovered,attacks.length)
      assert.equal(w.delivered,all.delivered-events.checkpoints[w.from/50].delivered)
      assert(w.empty<=w.work)
      for(const e of attacks){
        const next=events.routeCredits.find(([t,k])=>t>e.tick&&k===e.target)
        assert.equal(e.delay,next?next[0]-e.tick:null)
      }
    }
  }
})

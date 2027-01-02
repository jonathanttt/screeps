'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {inspect,outer}=require('./itinerary-report.cjs')
const job={seat:1,home:'W3N3',ticks:20000}
const d={
  frames:[{scores:[{rooms:{}},{rooms:{W2N3:800,W2N4:42,W1N3:219,W1N1:400}}]}],
  visits:{scoutTicks:120,outside:60,deep:6,arrivals:[{at:102,tick:140,room:'W2N4'}],
    sight:{W2N4:{first:75,back:12,paid:300},W1N3:{first:400,back:0,paid:0}}}
}
test('reports second ring production separately from direct scouts and receipts',()=>{
  const q=inspect(job,d)
  assert.equal(outer(d,job),261)
  assert.equal(q.arrivals,1)
  assert.equal(q.first,140)
  assert.deepEqual(q.rooms[0],{room:'W1N3',seen:400,first:null,visits:0,mined:219,paid:0,credited:0})
  assert.equal(q.rooms[1].seen,75)
  assert.equal(q.rooms[1].credited,12)
  assert.equal(q.rooms[1].first,140)
})
test('rejects a mislabelled first-ring visit',()=>{
  const copy=structuredClone(d)
  copy.visits.arrivals[0].room='W2N3'
  assert.throws(()=>inspect(job,copy))
})

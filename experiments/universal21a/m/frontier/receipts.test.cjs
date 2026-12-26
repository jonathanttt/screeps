'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {validate,rowsFor}=require('../west/report.cjs')
const {verify}=require('./report.cjs')
const {hash}=require('./extend.cjs')
const west=(s,m)=>require('../west/data/'+s+'-'+m+'.json')
const front=(s,m)=>require('./data/front-'+s+'-'+m+'.json')
for(const s of ['renew','defend']){
 test(s+' | same inputs, different choices, verified receipts',()=>{
  for(const m of ['home','one','portfolio','reinvest','continuity','reroute','hedge']){
   const r=front(s,m)
   verify(r)
   assert.equal(r.fingerprint,hash(m))
   assert.deepEqual(r.orders.map(o=>o[1].split('_')[0]),r.decisions.flatMap(a=>a[6]))
   assert(r.minBalance>=700)
  }
  assert.deepEqual(front(s,'continuity').orders,front(s,'reroute').orders)
  assert(front(s,'hedge').orders.some(o=>o[1].startsWith('guard_')))
  assert(front(s,'continuity').orders.length>front(s,'reinvest').orders.length)
 })
 test(s+' | contested ownership, physical receipts and denial are separate',()=>{
  const data=Object.keys(require('../west/plan.cjs').modes).map(m=>west(s,m))
  data.forEach(validate)
  const rows=rowsFor(data)
  const claim=rows.find(x=>x.mode==='claim'),cut=rows.find(x=>x.mode==='cut'),raid=rows.find(x=>x.mode==='raid')
  assert(claim.attacksOnReservation>0&&claim.held===0)
  assert(cut.held>0)
  assert(raid.hitsOnHaulers>0&&raid.denied>0)
  assert.equal(raid.net,raid.home-raid.cost)
  assert.notEqual(raid.net,raid.marginVsHold)
  assert(rows.some(x=>x.held===0&&x.newIncome>0&&x.net>0))
 })
}
test('Corrupted receipt, missing timestep and forged spend fail closed',()=>{
 const a=structuredClone(front('renew','reinvest'))
 a.received++
 assert.throws(()=>verify(a))
 const b=structuredClone(west('defend','claim'))
 b.trace.pop()
 assert.throws(()=>validate(b))
 const c=structuredClone(west('renew','escort'))
 c.us.spent=0
 assert.throws(()=>validate(c))
})

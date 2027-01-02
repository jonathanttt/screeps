'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {investment}=require('./foundry-policy.js')
const {build}=require('./pursuit.cjs')
const source={id:'a',steps:38,cost:41}
const i={seen:4900,ctrl:{cost:42},source}
const x={total:3000,last:4800}
const calc=(room,book={a:x},cap=550)=>investment({room},book,5000,cap,3,1500,3000)
test('finance remaining extension construction once across two productive sources',()=>{
  const one=calc(i)
  const two=calc({...i,spare:{...source,id:'b'}},{a:x,b:x})
  assert.equal(one.construction,4500)
  assert.equal(two.construction,4500)
  assert(two.net>one.net*2)
  assert.deepEqual(one,calc({...i,spare:{...source,id:'b'}}))
  assert(one.net>0)
  assert(calc(i,{a:x},300).net<0)
})
test('unproven or expired receipts and other owners do not release the builder',()=>{
  for(const a of [{seen:4500},{ctrl:null},{foreign:true},{brake:5010},{issue:'blocked'},{cycles:{a:142}}])assert(!calc({...i,...a}))
  assert(!calc(i,{a:{...x,last:4000}}))
  assert(!calc(i,{}))
  assert(!calc(i,{a:x},650))
})
test('Foundry only changes funding and retains every other player',()=>{
  const a=build(1,'Probe'),b=build(1,'Foundry')
  assert.deepEqual(b.job,require('./pursuit-Foundry-lock.json')[0])
  for(const seat of a.job.roles.slice(0,3))assert.equal(a.job.hashes[seat],b.job.hashes[seat])
  const x=a.r.modules[a.job.seat],y=b.r.modules[b.job.seat]
  assert.deepEqual(Object.keys(y).filter(k=>x[k]!==y[k]),['dx','foundry'])
})

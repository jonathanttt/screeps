'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {roster,plan,summarize}=require('./crown.cjs')
const jobs=require('./crown-lock.json')
test('three programs retain frozen identities and the composite preserves Civil with Horizon on both phases',()=>{
  assert.deepEqual(plan(),jobs)
  const {Civil,Horizon,Crown}=roster()
  for(const key of ['he_u18remote','u18remote']){
    new Function(Crown.m[key])
    assert(Crown.m[key].includes('lease.truck'))
    assert(!Crown.m[key].includes('renewBids'))
    assert.equal(Crown.m[key].includes('coveredAt'),Civil.m[key].includes('coveredAt'))
  }
  assert.equal(Crown.m.commands,Civil.m.commands)
  assert.equal(Crown.m.lease,Horizon.m.lease)
})
test('the same winner must beat every peer twice and pay for the change',()=>{
  const rows=jobs.flatMap(j=>j.versions.map((version,k)=>({version,seed:j.seed,seat:j.roles[k],
    growth:k===3?120:100,tail:k===3?25:20,survival:-20,delivered:500,upgrades:100,leaseAudit:{},commandAudit:{fight:10}})))
  assert.deepEqual(summarize(rows).repeat,[])
  for(const r of rows)if(r.version==='Crown')r.leaseAudit.digPaid=1
  assert.deepEqual(summarize(rows).byTwenty,['Crown'])
  rows.at(-1).growth--
  assert.deepEqual(summarize(rows).repeat,['Crown'])
  assert.deepEqual(summarize(rows).byTwenty,[])
  rows.at(-1).survival--
  assert.deepEqual(summarize(rows).repeat,[])
})

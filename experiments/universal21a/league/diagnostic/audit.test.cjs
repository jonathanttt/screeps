'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {programs}=require('../../../../research/audit/probe.cjs')
const {flags}=require('../../../../research/audit/status.cjs')
test('pin H2 phase-dependent features to prevent mistaken claims of inheritance',()=>{
 const candidates=programs()
 for(const [k,m] of Object.entries(candidates)){
  const {modules,...paths}=flags(m)
  assert.deepEqual(paths,{macro:false,phase:'2',forecastF:true,forecastE:false,budgetF:'true',budgetE:'false',
    shift:k!=='Last',pier:k==='Pier'})
  assert.equal(modules,{Last:80,Shift:81,Pier:82}[k])
 }
})

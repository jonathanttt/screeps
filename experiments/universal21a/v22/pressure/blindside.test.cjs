'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {arms,clocks,jobs,reserve}=require('./blindside.cjs')
const {build,scenarios}=require('./trials.cjs')
test('VRelay isolates the warning threshold with an identical dispatcher',()=>{
  const t=require('./trials.cjs')
  assert.equal(t.splitJobs.length,21)
  const grant=build('VRelay'),shield=build('Shield')
  for(const k of ['defense','he_defense']){
    assert.equal(shield[k].split('function assign(')[1],grant[k].split('function assign(')[1])
  }
  assert.deepEqual(grant,require('./dispatch.cjs').apply(build('Yield4'),'Relay'))
})
test('no calendar or map identity enters the reserve decision',()=>{
  assert.equal(reserve(6,250,251,1800),500)
  for(const args of [[5,1,25,3000],[6,251,300,3000],[6,240,240,3000],[6,0,0,2000],[6,5,700,1799]])
    assert.equal(reserve(...args),250)
  assert.equal(reserve(6,0,12000,3000),500)
})
test('all six controls see the same five surprise and no-attack fixtures',()=>{
  assert.equal(jobs.length,30)
  for(const [trial,clock] of Object.entries(clocks)){
    assert.deepEqual(scenarios[trial],clock)
    assert.deepEqual(jobs.filter(j=>j.trial===trial).map(j=>j.arm),arms)
  }
  const pairs=[['RallyShield','Relay'],['Shield','Yield4']]
  for(const [arm,baseline] of pairs){
    const m=build(arm),a=build(baseline)
    assert.deepEqual(Object.keys(m).filter(k=>m[k]!==a[k]),['defense','he_defense'])
    for(const k of ['defense','he_defense'])new Function('module','require',m[k])
  }
})

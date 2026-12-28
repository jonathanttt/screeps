'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {plan,summarize}=require('./joint.cjs')
test('frozen joint draw pairs identical defense packages on both economies',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./joint-lock.json'))
  const rows=jobs.flatMap(j=>j.versions.map((version,i)=>({version,seed:j.seed,seat:j.roles[i],
    growth:100+10*(i%2),tail:10+i,delivered:100,upgrades:100,survival:-i})))
  const report=summarize(rows)
  for(const m of report.maps)for(const e of m.effects){
    assert(Math.abs(e.growth-.10)<1e-6)
    assert.equal(e.tail,1)
    assert.equal(e.lost,1)
  }
  assert.throws(()=>summarize(rows.slice(1)))
  rows[0].seat=rows[4].seat
  assert.throws(()=>summarize(rows))
})

'use strict'
const assert=require('node:assert/strict'),{test}=require('node:test')
const {plan,build,recovery,summarize}=require('./expansion.cjs')
const jobs=require('./expansion-lock.json')
test('unchanged five-way pool, independent four-way rotations and fixed strategy bindings',()=>{
  assert.deepEqual(plan(),jobs)
  assert.deepEqual(require('./pool.cjs').plan(),require('./screen.json'))
  const {r}=build(jobs[0].seed,0)
  const [h,ra,f]=r.league.roles.map(i=>r.modules[i])
  assert.match(h.dx,/"feed":true,"limit":false/)
  assert.equal(h.dx,f.dx)
  assert.equal(h.escort,ra.block)
  assert.equal(h.opening,f.block)
  for(const src of Object.values(h))new Function('module','require',src)
  const m={}
  new Function('module','require',h.block)(m,id=>(sp,x)=>[id,x])
  for(const [n,k] of [[450,'opening'],[500,'escort'],[700,'escort'],[400,'opening']])
    assert.deepEqual(m.exports({room:{energyCapacityAvailable:n}},123),[k,123])
})
test('use all mature incidents, do not treat an unresolved line as a fast return',()=>{
  const stats=delays=>recovery([{limit:20000,episodes:[{tick:5000,delay:1},{tick:19701,delay:1},
    ...delays.map(delay=>({tick:19700,delay}))]}])
  assert.equal(stats([]).pass,false)
  assert.equal(stats([1,null]).pass,false)
  assert.equal(stats([1,60]).pass,false)
  assert.equal(stats([1,59]).pass,true)
  assert.equal(stats([5,7,null,320]).late,2)
  assert.equal(stats([5,7,null,320]).median,null)
  assert.equal(stats([5,7,null]).median,7)
})
test('one weak seat or failed map overrides high average',()=>{
  const rows=jobs.flatMap(j=>j.versions.map((version,k)=>({seed:j.seed,version,seat:j.roles[k],tail:k?5:8,
    growth:100,episodes:[{tick:6500,delay:30}],limit:j.ticks})))
  assert(summarize(rows).passed)
  rows[0].tail=4
  const s=summarize(rows)
  assert(!s.passed&&s.maps[0].gates.income&&!s.maps[0].gates.floor&&s.maps[1].passed)
})

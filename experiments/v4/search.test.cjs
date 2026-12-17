'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {search,estimate}=require('../../docs/logistics.js')
const chosen=require('./plans.json')
test('default search matches all measured finalists and covers all four controls',()=>{
  const rows=search()
  assert.equal(rows.length,360)
  assert.equal(new Set(rows.map(r=>JSON.stringify(r.plan))).size,360)
  const distinct=key=>new Set(rows.map(r=>JSON.stringify(r.plan[key]))).size
  assert(distinct('order')>7)
  assert.equal(distinct('docks'),16)
  assert.equal(distinct('buildAt'),7)
  for(const n of [0,1,2])assert.equal(rows.filter(r=>r.plan.containers===n).length,120)
  for(const {rank,id,...r} of chosen.slice(0,7))assert.deepEqual(rows[rank-1],r)
})
test('locked search respects queue, docks, count and earliest construction tick',()=>{
  const rows=search({budget:60,order:4,docks:2,containers:2,buildAt:1500})
  assert(rows.length>0&&rows.length<=60)
  for(const {plan:p,build} of rows){
    assert.equal(p.order.slice(0,5).join(' '),'m0 c0 m2 c2 m4')
    assert.deepEqual(p.docks,[[23,32],[27,32]])
    assert.equal(p.containers,2)
    assert.equal(p.buildAt,1500)
    assert.equal(build,10000)
  }
  for(const r of search({budget:60,containers:0,buildAt:500})){
    assert.equal(r.build,0)
    assert.equal(r.plan.buildAt,0)
  }
  assert.throws(()=>search({budget:10000}))
})
test('published replay agrees with plan, CSV, finish time and S2 checkpoint',()=>{
  const read=name=>fs.readFileSync(require('node:path').resolve(__dirname,'../../docs/',name),'utf8')
  const {runs,total}=JSON.parse(read('v4-data.js').slice('window.V4DATA='.length))
  const rows=read('v4-results.csv').trim().split(/\r?\n/).slice(1).map(line=>line.split(','))
  assert.equal(total,40)
  assert.equal(rows.length,total)
  assert.equal(runs.length,total+1)
  for(const row of rows){
    const r=runs.find(v=>v.id===row[0])
    assert.equal(r.frames.at(-1).tick,Number(row[7]))
    assert.equal(r.milestones.rcl3,Number(row[7]))
    assert.equal(r.frames.at(-1).rcl,3)
    assert.equal(r.frames.at(-1).build,r.plan.containers*5000)
    if(r.initial)assert.equal(estimate(r.plan).hit,Number(row[5]))
  }
  assert.equal(runs[0].id,'s2')
  assert.equal(runs[0].milestones.rcl3,3063)
  assert.equal(runs[0].frames.find(f=>f.tick===3000).upgrades,43949)
})

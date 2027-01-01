'use strict'
// Compare each branch to its strongest live opponent over the same time
// interval. Split ties evenly. Never pool the best metric from each rival.
const assert=require('node:assert/strict')
const {file}=require('./watch-plan.cjs')
const fields=['net','local','remote','delivered','truck','army','spawn','other','lost','upgrades']
function average(rows){
  assert(rows.length)
  return Object.fromEntries(fields.map(k=>[k,rows.reduce((a,r)=>a+r[k],0)/rows.length]))
}
function gap(rows,seat){
  assert.equal(rows.length,4)
  for(const r of rows){
    assert(fields.every(k=>Number.isFinite(r[k])))
    assert.equal(r.net,r.local+r.delivered-r.spawn-r.other)
  }
  const mine=rows[seat],peers=rows.filter((_,i)=>i!==seat)
  const best=Math.max(...peers.map(p=>p.net))
  const ref=average(peers.filter(p=>p.net===best))
  return Object.fromEntries(fields.map(k=>[k,mine[k]-ref[k]]))
}
function report(){
  const field=require('./watch-field.json'),{samples}=require('./watch-results.json')
  const list=[...require('./watch-lock.json'),...require('./volley-lock.json')].map(j=>{
    const m=require(file(j.key))
    const d=gap(m.frames.at(-1).stats,j.seat)
    const ref=field.runs.find(r=>r.index===j.index&&r.arm===j.arm&&r.repeat===j.repeat)
    assert.equal(ref.delta,d.net)
    return {index:j.index,arm:j.arm,...d}
  })
  const summary=(k,v)=>{
    const runs=list.filter(r=>r[k]===v)
    assert.equal(runs.length,k==='index'?8:samples.length*2)
    return average(runs)
  }
  return {arms:field.summary.map(a=>({arm:a.arm,...summary('arm',a.arm)})),
    starts:samples.map(s=>({index:s.index,seed:s.seed,home:s.home,...summary('index',s.index)}))}
}
if(require.main===module)require('./pool.cjs').saveOnce('watch-gap.json',report())
module.exports={average,gap,report}

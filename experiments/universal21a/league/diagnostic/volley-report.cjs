'use strict'
const assert=require('node:assert/strict')
const {file}=require('./watch-plan.cjs')
const {plan}=require('./volley.cjs')
const fields=['net','delivered','lost','army','upgrades','remote','rivals']
const counters=['mass','switches','fired','held','evaded','steps']
const total=a=>a.reduce((n,v)=>n+v,0)
const mean=a=>total(a)/a.length
const pick=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]))
function trial(job,ref,match){
  for(const k of Object.keys(job))assert.deepEqual(match[k],job[k])
  for(const k of ['digest','seed','home','tick','first','index','rotation'])assert.equal(ref[k],match[k])
  assert.equal(match.engine,'4.4.3')
  assert.equal(match.endTime,job.tick+1001)
  assert.equal(match.frames.length,21)
  const frames=match.frames.map((f,k)=>{
    const s=f.stats[job.seat]
    assert.equal(f.t,k*50)
    assert.equal(s.net,s.local+s.delivered-s.spawn-s.other)
    const rivals=total(ref.areas.map(n=>f.byRoom[n]?.rivals||0))
    const readings={...s,rivals}
    const out=pick(fields,n=>readings[n])
    const actions=pick(counters,n=>f.actions?.[n]??0)
    for(const v of Object.values({...actions,...out}))assert(Number.isFinite(v))
    for(const n of counters)if(k)assert(actions[n]>=(match.frames[k-1].actions?.[n]??0))
    return {t:f.t,...out,...actions}
  })
  return {code:match.code,repeat:job.repeat,frames}
}
function aggregate(samples){
  const avg=arm=>pick(fields,k=>mean(samples.map(s=>s.stats[arm][k])))
  const wins=samples.filter(s=>s.stats.Volley.net>Math.max(...['Anchor','Watch','Harbor'].map(a=>s.stats[a].net))).length
  const totals=pick(counters,n=>total(samples.flatMap(s=>s.paths.map(p=>p.frames.at(-1)[n]))))
  return {n:samples.length,stats:pick(['Anchor','Watch','Harbor','Volley'],avg),wins,totals}
}
function report(){
  const jobs=plan()
  assert.deepEqual(jobs,require('./volley-lock.json'))
  const controls=require('./watch-results.json')
  assert.equal(jobs.length,controls.samples.length*2)
  const samples=controls.samples.map(s=>{
    const paths=jobs.filter(j=>j.index===s.index).map(j=>trial(j,s,require(file(j.key))))
    assert.deepEqual(paths.map(p=>p.repeat),[1,2])
    assert.equal(paths[0].code,paths[1].code)
    const stats={...s.stats,Volley:pick(fields,k=>mean(paths.map(p=>p.frames.at(-1)[k])))}
    return {index:s.index,seed:s.seed,home:s.home,stats,paths}
  })
  const maps=controls.maps.map(m=>({seed:m.seed,...aggregate(samples.filter(s=>s.seed===m.seed))}))
  const all=aggregate(samples)
  const pass=all.wins>all.n/2&&maps.length===2&&maps.every(m=>m.totals.fired>0&&m.totals.steps>0&&
    ['Harbor','Anchor','Watch'].every(k=>{
      const w=m.stats.Volley,b=m.stats[k]
      return w.net>b.net&&w.delivered>=b.delivered&&w.lost<=b.lost
    }))
  return {all,maps,samples,pass}
}
if(require.main===module){
  const r=report()
  require('./pool.cjs').saveOnce('volley-results.json',r)
  console.log('screen',r.pass,'won',r.all.wins,r.all.totals)
  console.table(r.all.stats)
}
module.exports={report,trial,aggregate}

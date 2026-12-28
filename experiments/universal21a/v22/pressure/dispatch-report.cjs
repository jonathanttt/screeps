'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {aggregate,traffic}=require('./gate-report.cjs')
const {read,build,dispatchArms,dispatchJobs,row,schedule}=require('./trials.cjs')
const {hash}=require('./lab/base.cjs')
// Count every pre-raid tick with unmet tower demand. The first failed gate
// is mutually exclusive. Availability and interrupted moves are overlays.
const keys=['bank','budget','ceiling','empty','loading','protected','assigned','skipped']
function count(data){
  const n=Object.fromEntries(keys.map(k=>[k,0]))
  Object.assign(n,{ticks:0,available:0,blockedWithTruck:0,interrupted:0,continued:0,delivered:0})
  for(const f of data.frames){
    if(f.tick>=data.clock.raid||data.trial==='peace')break
    const {dispatch:d,deficit}=f.refill
    if(!(deficit>0))continue
    n.ticks++
    const k=d?.block||'skipped'
    assert(keys.includes(k))
    n[k]++
    if(!d)continue
    assert(d.loaded>=d.out&&d.out>=d.free)
    if(d.free>0){
      n.available++
      if(k!=='assigned')n.blockedWithTruck++
    }
    if(d.prior)n[k==='assigned'?'continued':'interrupted']++
    if(f.refill.reason==='transfer')n.delivered++
  }
  assert.equal(keys.reduce((s,k)=>s+n[k],0),n.ticks)
  return n
}
function compare(a,b){
  // Same order is unnecessary. Require identical economic totals and tower
  // energy every tick. CPU, internal IDs and the new probes are excluded.
  const signature=f=>[f.bank,f.stock,f.towerFill,f.upgrades,f.local,f.delivered,f.attackDeaths,
    f.damage,f.spawnCost,f.shots,...f.towers.map(t=>t[3])]
  return a.frames.findIndex((f,i)=>JSON.stringify(signature(f))!==JSON.stringify(signature(b.frames[i])))+1
}
function report(){
  const codes=Object.fromEntries(dispatchArms.map(a=>[a,hash(JSON.stringify(build(a)))]))
  const rows=dispatchJobs.map(({arm,trial})=>{
    const d=read(arm,trial)
    assert.equal(d.code,codes[arm])
    assert.equal(d.snapshot,85112700)
    const result={...row(d),...traffic(d),checks:count(d)}
    if(arm==='Trace')result.firstDifference=compare(d,read('Rally4',trial))
    if(trial!=='peace')assert(d.frames.some(f=>f.refill.dispatch))
    return result
  })
  function summarize(group){
    const summary=aggregate(group,dispatchArms)
    for(const r of summary){
      const subset=group.filter(s=>s.arm===r.arm)
      const sum=k=>subset.reduce((v,s)=>v+s[k],0)
      r.prefill=sum('beforeFill')
      r.dry=sum('noTower')
      r.checks=Object.fromEntries(Object.keys(subset[0].checks).map(k=>[k,subset.reduce((s,x)=>s+x.checks[k],0)]))
    }
    return summary
  }
  const data={schedule,rows,war:summarize(rows.filter(r=>r.trial!=='peace')),peace:summarize(rows.filter(r=>r.trial==='peace'))}
  assert.deepEqual(JSON.parse(JSON.stringify(data)),data,'reject non-finite metrics')
  const file=path.join(__dirname,'dispatch-results.json')
  if(fs.existsSync(file))assert.deepEqual(data,JSON.parse(fs.readFileSync(file)))
  else fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
  return data
}
module.exports={count,compare,report}
if(require.main===module){
  const r=report()
  console.table(r.war.map(({checks,...row})=>row))
  console.table(r.war.map(r=>({arm:r.arm,...r.checks})))
  console.log('First diverging tick per control, zero if unchanged',r.rows.filter(r=>r.arm==='Trace').map(r=>r.firstDifference))
}

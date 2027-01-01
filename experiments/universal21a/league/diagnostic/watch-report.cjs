'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {plan,file,arms}=require('./watch-plan.cjs')
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
const keys=['net','delivered','upgrades','lost','army','remote','other','local','spawn','covered','redirect','release','original','rivals','elsewhere','armedHere','armedAway']
const row=f=>Object.fromEntries(keys.map(k=>[k,f(k)]))
function summarize(games){
  const a=games[0]
  assert.equal(games.length,arms.length*2)
  const areas=[...new Set(a.initial.map(x=>x.room))]
  const paths=[]
  for(const arm of arms){
    const pair=games.filter(d=>d.arm===arm).sort((a,b)=>a.repeat-b.repeat)
    assert.deepEqual(pair.map(r=>r.repeat),[1,2])
    assert.equal(pair[0].code,pair[1].code)
    for(const d of pair){
      for(const k of ['index','digest','first','seed','seat','rotation','tick','engine','fingerprint','home']){
        assert(a[k]!=null,k)
        assert.equal(d[k],a[k],k)
      }
      assert.deepEqual(d.frames[0],a.frames[0])
      assert.equal(d.engine,'4.4.3')
      assert.equal(d.endTime,d.tick+1001)
      assert.equal(d.frames.length,21)
      const frames=d.frames.map((f,k)=>{
        assert.equal(f.t,k*50)
        const s=f.stats[d.seat]
        assert.equal(s.net,s.local+s.delivered-s.spawn-s.other)
        const sum=filter=>d.orders.filter(x=>x.t<=f.t&&filter(x)).reduce((n,r)=>n+r.cost,0)
        const armedHere=sum(r=>areas.includes(r.room)),armedAway=sum(r=>!areas.includes(r.room))
        assert(armedHere+armedAway<=s.army)
        const original=areas.reduce((n,name)=>n+(f.byRoom[name]?.mine||0),0)
        assert.equal(s.remote,Object.values(f.byRoom).reduce((n,x)=>n+x.mine,0))
        const rivals=areas.reduce((n,name)=>n+(f.byRoom[name]?.rivals||0),0)
        const all={...s,armedHere,armedAway,original,rivals,elsewhere:s.remote-original,covered:f.covered,redirect:f.redirect,release:f.release}
        return {t:f.t,...row(k=>{assert(Number.isFinite(all[k]));return all[k]})}
      })
      paths.push({arm,repeat:d.repeat,withdrawal:d.withdrawal??null,alarm:d.firstAlarm??null,
        code:d.code,frames,orders:d.orders,patrol:d.patrol})
    }
  }
  assert.equal(new Set(paths.map(r=>r.code)).size,arms.length)
  const ends=arm=>paths.filter(r=>r.arm===arm).map(r=>r.frames.at(-1))
  const stats=Object.fromEntries(arms.map(arm=>[arm,row(k=>mean(ends(arm).map(r=>r[k])))]))
  const noise=row(k=>mean(arms.map(arm=>Math.abs(ends(arm)[0][k]-ends(arm)[1][k]))))
  const {seed,home,tick,index,rotation,digest,first}=a
  return {seed,home,tick,index,rotation,digest,first,areas,stats,noise,paths}
}
function aggregate(samples){
  const stats=Object.fromEntries(arms.map(arm=>[arm,row(k=>mean(samples.map(s=>s.stats[arm][k])))]))
  const noise=row(k=>mean(samples.map(s=>s.noise[k])))
  const wins=samples.filter(s=>s.stats.Watch.net>Math.max(s.stats.Anchor.net,s.stats.Harbor.net)).length
  const active=samples.filter(s=>s.stats.Watch.redirect+s.stats.Watch.release>0).length
  return {n:samples.length,wins,active,stats,noise}
}
function evaluate(samples){
  const all=aggregate(samples)
  const maps=[...new Set(samples.map(r=>r.seed))].map(seed=>({seed,...aggregate(samples.filter(s=>s.seed===seed))}))
  // Screen for a full match, not for promotion. Keep the repeated-run
  // spread visible, and include every start even if the policy never fired.
  const pass=maps.length===2&&maps.every(m=>m.active>0&&['Anchor','Harbor'].every(k=>{
    const w=m.stats.Watch,b=m.stats[k]
    return w.net>b.net&&w.delivered>=b.delivered&&w.lost<=b.lost
  }))&&all.wins>all.n/2
  return {all,maps,pass,samples}
}
function report(){
  const jobs=plan()
  assert.deepEqual(jobs,require('./watch-lock.json'))
  const records=jobs.map(j=>{
    const d=JSON.parse(fs.readFileSync(file(j.key)))
    for(const k of Object.keys(j))assert.deepEqual(d[k],j[k])
    return d
  })
  return evaluate([...new Set(jobs.map(j=>j.index))].map(i=>summarize(records.filter(d=>d.index===i))))
}
if(require.main===module){
  const r=report()
  require('./pool.cjs').saveOnce('watch-results.json',r)
  console.log('screen',r.pass,'won',r.all.wins,'active',r.all.active)
  console.table(r.all.stats)
}
module.exports={summarize,aggregate,evaluate,report}

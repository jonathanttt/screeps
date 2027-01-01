'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {plan,output,arms}=require('./muster-plan.cjs')
const keys=['net','local','remote','delivered','upgrades','spawn','lost','credited','miners','output','productive','blocked','relieved','idle','restored']
function avg(a){return a.reduce((s,v)=>s+v,0)/a.length}
const object=fn=>Object.fromEntries(keys.map(k=>[k,fn(k)]))
function pair(games){
  const a=games[0]
  assert.deepEqual(games.map(x=>x.arm),arms)
  for(const r of games){
    for(const k of ['digest','code','first','tick','seed','home','seat','rotation','slot','tag','horizon','fingerprint']){
      assert(r[k]!=null,k)
      assert.equal(a[k],r[k],k)
    }
    assert.equal(r.tick+r.horizon+1,r.endTime)
    assert.deepEqual(a.frames[0],r.frames[0])
    assert.equal(r.frames.length,16)
    for(const [j,v]of r.frames.entries()){
      assert.equal(v.t,j*50)
      for(const k of keys)assert(Number.isFinite(v[k]),k)
      assert.equal(v.net,v.local+v.delivered-v.spawn-v.other)
      assert(v.remote>=v.output)
    }
    if(['Original','Repeat'].includes(r.arm))assert.equal(r.frames.at(-1).relieved,0)
  }
  const end=games.map(r=>r.frames.at(-1))
  const base=object(k=>(end[0][k]+end[2][k])/2),muster=object(k=>(end[1][k]+end[3][k])/2)
  const noise=object(k=>(Math.abs(end[0][k]-end[2][k])+Math.abs(end[1][k]-end[3][k]))/2)
  const delta=object(k=>muster[k]-base[k])
  const paths=games.map(r=>({arm:r.arm,frames:r.frames.map(f=>({t:f.t,first:f.first,...object(k=>f[k])}))}))
  return {key:a.tag+'-'+a.slot,seed:a.seed,home:a.home,tick:a.tick,initial:a.initial,paths,base,muster,noise,delta}
}
function report(partial=false){
  const jobs=plan(),samples=[]
  assert.deepEqual(jobs,require('./muster-lock.json'))
  for(let x=0;x<jobs.length;x+=4){
    const rows=jobs.slice(x,x+4)
    if(partial&&!rows.every(r=>fs.existsSync(output(r.key))))continue
    samples.push(pair(arms.map(a=>{
      const j=rows.find(r=>r.arm===a),r=JSON.parse(fs.readFileSync(output(j.key)))
      for(const k of Object.keys(j))assert.deepEqual(r[k],j[k],k)
      return r
    })))
  }
  if(!samples.length)return {samples}
  const mean=k=>object(field=>avg(samples.map(s=>s[k][field])))
  return {samples,n:samples.length,units:samples.flatMap(s=>s.initial).length,base:mean('base'),muster:mean('muster'),
    noise:mean('noise'),delta:mean('delta'),wins:object(k=>samples.filter(s=>s.delta[k]>0).length)}
}
if(require.main===module){
  const partial=process.argv.includes('--partial'),data=report(partial),{samples,...summary}=data
  if(!partial)require('./pool.cjs').saveOnce('muster-results.json',data)
  console.log(summary)
}
module.exports={report,pair}

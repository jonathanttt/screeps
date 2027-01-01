'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {arms,output,plan}=require('./control-plan.cjs')
const tests=arms.slice(2)
const economy=['net','delivered','upgrades','lost','army','spawn','remote','local','other','truck','liquid']
const rooms=['present','near','double','mixed','mine','rivals','reserve','foreign','rv','cost','credited']
const fields=[...economy,'lead','moves','bids','paid',...rooms]
const sum=a=>a.reduce((s,n)=>s+n,0)
const avg=a=>sum(a)/a.length
const median=a=>{
  const b=a.slice().sort((x,y)=>x-y)
  return (b[Math.floor((a.length-1)/2)]+b[Math.floor(a.length/2)])/2
}
function metrics(fn){return Object.fromEntries(fields.map(k=>[k,fn(k)]))}
function clean(job,r){
  for(const k of Object.keys(job))assert.equal(r[k],job[k],k)
  assert.equal(r.endTime,r.tick+r.horizon+1)
  assert.equal(r.frames.length,r.horizon/50+1)
  const frames=r.frames.map((f,j)=>{
    const s=f.stats[r.seat],others=f.stats.filter((_,i)=>i!==r.seat)
    assert.equal(s.net,s.local+s.delivered-s.spawn-s.other)
    assert.equal(f.t,j*50)
    assert.equal(others.length,3)
    const a={t:f.t,...s,moves:f.moves,bids:f.bids,paid:f.paid,
      lead:s.net-Math.max(...others.map(b=>b.net))}
    for(const k of rooms)a[k]=sum(Object.values(f.rooms).map(x=>x[k]))
    assert.equal(a.remote,a.mine)
    assert(a.near<=a.present&&a.double<=a.near&&a.mixed<=a.near)
    for(const k of fields)assert(Number.isFinite(a[k]),k)
    if(!['Guard','Pair'].includes(r.arm))assert.equal(a.moves,0)
    if(!['Claim','Pair'].includes(r.arm))assert.equal(a.bids+a.paid,0)
    return a
  })
  return {arm:r.arm,frames,rooms:r.frames.at(-1).rooms}
}
function pair(jobs){
  const rows=jobs.map(j=>JSON.parse(fs.readFileSync(output(j.key))))
  assert.deepEqual(rows.map(x=>x.arm),arms)
  for(const r of rows)for(const k of ['digest','code','first','tick','seed','home','seat','rotation','slot','tag','horizon','fingerprint']){
    assert(r[k]!=null,k)
    assert.equal(rows[0][k],r[k],k)
  }
  const {tag,slot,seed,home,tick,rotation,seat,first,digest,code}=rows[0]
  const paths=rows.map((r,i)=>clean(jobs[i],r))
  for(const p of paths)assert.deepEqual(p.frames[0],paths[0].frames[0])
  return {key:tag+'-'+slot,seed,rotation,home,tick,seat,first,digest,code,paths}
}
function diff(paths,i,frame=-1){
  const v=j=>paths[j].frames.at(frame)
  const a=v(0),b=v(1),p=v(i)
  return metrics(k=>p[k]-(a[k]+b[k])/2)
}
function summarize(samples){
  assert(samples.length)
  const noise=metrics(k=>avg(samples.map(s=>Math.abs(s.paths[0].frames.at(-1)[k]-s.paths[1].frames.at(-1)[k]))))
  const seeds=[...new Set(samples.map(s=>s.seed))]
  const effects=tests.map((arm,index)=>{
    const i=index+2,rows=samples.map(s=>diff(s.paths,i))
    const means=metrics(k=>avg(rows.map(a=>a[k])))
    const wins=rows.filter(r=>r.net>0).length
    const byMap=seeds.map(seed=>{
      const group=samples.filter(s=>s.seed===seed)
      const seats=[...new Set(group.map(s=>s.home))]
      const net=avg(seats.map(home=>avg(group.filter(s=>s.home===home).map(s=>diff(s.paths,i).net))))
      return {seed,n:group.length,seats:seats.length,net}
    })
    const touched=key=>samples.filter(s=>s.paths[i].frames.at(-1)[key]>0).length
    const moves=touched('moves'),paid=touched('paid')
    const active=(!['Guard','Pair'].includes(arm)||moves>0)&&(!['Claim','Pair'].includes(arm)||paid>0)
    const mid=median(rows.map(a=>a.net))
    const pass=active&&means.net>noise.net&&means.lead>0&&mid>0&&byMap.length>=2&&byMap.every(g=>g.net>0)
    return {arm,wins,moves,paid,means,median:mid,min:Math.min(...rows.map(a=>a.net)),byMap,pass}
  })
  const interaction=metrics(k=>effects[2].means[k]-effects[0].means[k]-effects[1].means[k])
  return {n:samples.length,noise,effects,interaction}
}
function report(partial=false){
  const jobs=plan(),samples=[]
  assert.deepEqual(jobs,require('./control-lock.json'))
  for(let x=0;x<jobs.length;x+=arms.length){
    const batch=jobs.slice(x,x+arms.length)
    if(partial&&!batch.every(j=>fs.existsSync(output(j.key))))continue
    samples.push(pair(arms.map(a=>batch.find(j=>j.arm===a))))
  }
  return {samples,summary:samples.length?summarize(samples):null}
}
if(require.main===module){
  const partial=process.argv.includes('--partial'),data=report(partial)
  if(!partial)require('./pool.cjs').saveOnce('control-results.json',data)
  console.log(JSON.stringify(data.summary))
}
module.exports={clean,metrics,pair,report,summarize,diff}

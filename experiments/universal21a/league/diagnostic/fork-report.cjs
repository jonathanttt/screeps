'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {plan,arms,output}=require('./fork-plan.cjs')
const keys=['net','upgrades','liquid','delivered','spawn','truck','army','lost','local','remote','other']
function diff(a,b){
  return Object.fromEntries(keys.map(k=>[k,a[k]-b[k]]))
}
const avg=(rows,k)=>rows.length?rows.reduce((n,r)=>n+r[k],0)/rows.length:null
function armData(row,record){
  for(const k of ['seed','slot','tag','tick','rotation','arm','digest','horizon'])assert.equal(row[k],record[k],k)
  assert.equal(record.endTime,row.tick+row.horizon+1)
  assert.equal(record.frames.length,row.horizon/50+1)
  assert.equal(record.early.length,121)
  const frames=record.frames.map((f,j)=>{
    assert.equal(f.t,j*50)
    assert.equal(f.stats.length,4)
    const s=f.stats[record.seat]
    for(const k of keys)assert(Number.isFinite(s[k]))
    assert.equal(s.net,s.local+s.delivered-s.spawn-s.other)
    return {...s,t:f.t,trucks:f.roster.rc||0,miners:f.roster.rm||0}
  })
  const action=record.trace.find(x=>x.action)
  if(action)assert.equal(action.action,row.arm)
  assert.equal(record.orders.reduce((n,r)=>n+r.price,0),frames.at(-1).spawn)
  const summary={arm:row.arm,frames,first:record.trace[0]||null,used:record.trace.filter(r=>r.action).length,
    orders:record.orders,firstAction:action?.t||null}
  const cart=record.orders.find(o=>o.advance&&o.line===summary.first?.line)
  summary.next=cart?.t||null
  return summary
}
function paired(records){
  assert.deepEqual(records.map(r=>r.arm),arms)
  const anchor=records[0]
  for(const r of records){
    for(const k of ['digest','seat','seed','tick','rotation','code'])assert.equal(r[k],anchor[k])
    assert.deepEqual(r.frames[0],anchor.frames[0])
  }
  const first=anchor.trace[0]
  if(!first)return {match:false,why:'noBid'}
  for(const r of records){
    for(const k of ['t','bank','gain','line','cost'])if(first[k]!==r.trace[0]?.[k])return {match:false,why:'order'}
    for(let t=0;t<first.t;t++)if(r.early[t]!==anchor.early[t])return {match:false,why:'world'}
  }
  for(const r of records.slice(2))assert.equal(r.trace[0].action,r.arm)
  return {match:true,why:'same'}
}
// Detect an unchanged dispatch even when the reserve flag was set.
// Count only actual spawning orders, ignoring different random object ids.
function dispatch(arms){
  const order=(a,until)=>JSON.stringify(a.orders.filter(o=>o.t<=until)
    .map(o=>[o.t,o.role,o.price,o.line,o.advance,o.military]))
  const stop=(arms[0].first?.t||1)+23
  const ctrl=order(arms[0],stop)
  const stable=ctrl===order(arms[1],stop)
  return {stable,Wait:order(arms[2],stop)!==ctrl,Fit:order(arms[3],stop)!==ctrl}
}
function analyze(sets){
  const comparisons=sets.map(item=>{
    const [a,b,w,f]=item.arms.map(r=>r.frames.at(-1))
    const mid=Object.fromEntries(keys.map(k=>[k,(a[k]+b[k])/2]))
    return {...item,dispatch:dispatch(item.arms),deltas:{noise:diff(b,a),Wait:diff(w,mid),Fit:diff(f,mid)}}
  })
  const clean=comparisons.filter(c=>c.match)
  const summaries=[comparisons,clean].map((group,i)=>{
    const effects=['Wait','Fit'].map(arm=>{
      const rows=group.map(r=>r.deltas[arm])
      const means=Object.fromEntries(keys.map(k=>[k,avg(rows,k)]))
      const byMap=[...new Set(group.map(r=>r.seed))].map(seed=>{
        const rs=group.filter(r=>r.seed===seed)
        return {seed,n:rs.length,delta:avg(rs.map(r=>r.deltas[arm]),'net')}
      })
      const noise=avg(group.map(r=>({net:Math.abs(r.deltas.noise.net)})),'net')
      // Screening rule only. Rotations on one map are not independent maps.
      const passes=i===1&&rows.length>=8&&byMap.length>=2&&byMap.every(m=>m.delta>0)&&
        means.net>noise&&means.upgrades>=0&&means.lost<=0
      const stable=group.filter(r=>r.dispatch.stable&&r.match)
      const changed=stable.filter(r=>r.dispatch[arm]).length
      const path=[100,500,1000,1500].map(t=>{
        const series=group.map(s=>{
          const index=arm==='Wait'?2:3
          const [a,b,x]=[0,1,index].map(i=>s.arms[i].frames[t/50])
          if(!x)return
          return {net:x.net-(a.net+b.net)/2,delivery:x.delivered-(a.delivered+b.delivered)/2,
            cost:x.spawn-(a.spawn+b.spawn)/2,noise:Math.abs(a.net-b.net)}
        }).filter(Boolean)
        return {t,net:avg(series,'net'),delivery:avg(series,'delivery'),cost:avg(series,'cost'),noise:avg(series,'noise')}
      })
      return {arm,means,noise,byMap,wins:rows.filter(r=>r.net>0).length,stable:stable.length,changed,path,passes}
    })
    return {group:i?'matched':'all',n:group.length,effects}
  })
  return {comparisons,summaries}
}
function report(){
  const jobs=plan()
  assert.deepEqual(jobs,require('./fork-lock.json'))
  const sets=[]
  for(const key of new Set(jobs.map(r=>r.tag+'-'+r.slot))){
    const rows=arms.map(arm=>jobs.find(r=>r.key===key+'-'+arm))
    const records=rows.map(r=>JSON.parse(fs.readFileSync(output(r.key))))
    const {seed,rotation,tick,horizon,seat,digest}=records[0]
    const {r}=require('./harbor.cjs').build(seed,rotation)
    const room=r.world.rooms[r.players[seat].room]
    sets.push({seed,rotation,room,key,tick,horizon,seat,digest,...paired(records),
      arms:records.map((r,i)=>armData(rows[i],r))})
  }
  const {base,jobs:sources}=require('./fork-collect.cjs'),path=require('node:path')
  const coverage=sources.map(([seed,rotation],i)=>{
    const start=JSON.parse(fs.readFileSync(path.join(base,'source'+i,'start.json')))
    const saved=JSON.parse(fs.readFileSync(path.join(base,'source'+i,'done.json')))
    const items=sets.filter(s=>s.seed===seed&&s.rotation===rotation)
    assert.equal(saved.length,items.length)
    assert.equal(start.job.roles[3],start.seat)
    const g=require('./harbor.cjs').build(seed,rotation).r
    return {seed,rotation,room:g.world.rooms[g.players[start.seat].room],
      until:saved.length===3?saved.at(-1).attempt:17000,count:saved.length,
      matched:items.filter(s=>s.match).length}
  })
  return {...analyze(sets),coverage}
}
if(require.main===module){
  const result=report()
  require('./pool.cjs').saveOnce('fork-results.json',result)
  console.log(JSON.stringify(result.summaries))
}
module.exports={paired,armData,analyze,report,dispatch}

'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {plan,arms}=require('./convert-plan.cjs'),{file}=require('./convert-run.cjs')
const {root}=require('./conversion.cjs')
function summarize(r,p){
  for(const key of ['engine','slot','index','horizon','arm','digest','code','home','seat','seed']){
    assert.equal(r[key],key==='engine'?'4.4.3':p[key],key)
  }
  assert.equal(r.endTime,r.slot+r.horizon+1)
  if(p.arm==='Return')assert.equal(r.intentClock,r.endTime-1,'absolute tick required for Return')
  assert.deepEqual(r.frames.map(f=>f.t),Array.from({length:p.horizon/50+1},(_,i)=>i*50))
  const f=r.frames.at(-1),s=f.stats[p.seat],a=r.sample.at(-1)
  assert.equal(a.format,2)
  assert.equal(r.sample.length,p.horizon/250)
  assert.equal(a.tick,p.horizon)
  // meter initializes its owner lookup at t=0 and checks upgrade vs DB GCL.
  // The auxiliary sampler starts at t=1 and lacks owners for that first tick.
  const omitted={local:s.local-(a.local||0),upgrades:s.upgrades-(a.upgrade||0)}
  assert(omitted.local>=0&&omitted.upgrades>=0)
  assert.equal(s.army,r.orders.filter(o=>o.military).reduce((n,o)=>n+o.price,0))
  assert.equal(s.spawn,r.orders.reduce((n,o)=>n+o.price,0))
  const stats={...s,fed:a.fed||0,empty:a.empty||0,travel:a.travel||0,
    mine:a.decay.mine,controller:a.decay.ctrl,otherDecay:a.decay.other,
    rival:Math.max(...f.stats.filter((_,i)=>i!==p.seat).map(x=>x.upgrades))}
  assert.equal(s.net,s.local+s.delivered-s.other-s.spawn)
  return {arm:p.arm,code:p.code,initial:r.initial,stats,omitted,traffic:f.traffic,hitBy:a.hitBy,
    bids:[f.boosts,f.offers,f.changes,f.orphan],
    trigger:{Sweep:f.sweeps,Flow:Number(f.offers>0&&f.changes>0),Drain:f.boosts,Spend:f.offers,Dock:f.changes,Return:f.traffic?.moves}[p.arm]||0,
    staff:Object.fromEntries(['u','c','rc'].map(k=>[k,r.orders.filter(o=>o.role===k).reduce((n,o)=>n+o.price,0)])),
    firstOrders:r.orders.slice(0,3)}
}
function analyze(rows){
  const ordered=arms.map(k=>rows.find(x=>x.arm===k))
  assert(ordered.every(Boolean))
  assert(ordered.every(o=>ordered[0].initial===o.initial))
  const [base,...rest]=ordered,repeat=rest.pop()
  assert.equal(base.code,repeat.code)
  for(const variant of ['Return','Flow','Sweep']){
    const row=rows.find(x=>x.arm===variant)
    if(row){assert.equal(row.initial,base.initial);rest.push(row)}
  }
  const diff=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,a[k]-b[k]]))
  const mean=Object.fromEntries(Object.keys(base.stats).map(k=>[k,(base.stats[k]+repeat.stats[k])/2]))
  return {repeatDelta:diff(repeat.stats,base.stats),delta:rest.map(r=>({arm:r.arm,...diff(r.stats,mean)}))}
}
function aggregate(slot,partial,extra=null){
  const specs=extra?[...plan(slot),...plan(slot,extra)]:plan(slot)
  return [5,7].map(index=>{
    const jobs=specs.filter(p=>p.index===index)
    const rows=jobs.flatMap(p=>{
      const name=file(index,slot,p.arm)
      if(partial&&!fs.existsSync(name))return []
      return [summarize(JSON.parse(fs.readFileSync(name)),p)]
    })
    const x=jobs[0]
    return {index,slot,home:x.home,seed:x.seed,horizon:x.horizon,digest:x.digest,rows,
      ...(rows.length===jobs.length?analyze(rows):{})}
  })
}
// Only a screen for the next full-length round. Do not count fork wins.
function verdict(groups,arm){
  const cases=groups.filter(g=>arm!=='Return'||g.slot===8000)
  const result={arm,qualified:false,count:cases.length}
  const needed=arm==='Return'?[8000]:[3500,8000]
  if(cases.length!==needed.length*2||needed.some(t=>['W1N1','W2N2'].some(h=>
    cases.filter(g=>g.home===h&&g.slot===t).length!==1)))return {...result,reason:'incomplete'}
  if(!cases.length||cases.some(g=>!g.delta))return {...result,reason:'incomplete'}
  if(cases.some(g=>!g.delta.some(x=>x.arm===arm)||!g.rows.some(x=>x.arm===arm)))return {...result,reason:'incomplete'}
  const rows=cases.map(g=>{
    const d=g.delta.find(x=>x.arm===arm)
    const triggered=g.rows.find(x=>x.arm===arm).trigger>0
    return {home:g.home,slot:g.slot,triggered,margin:d.upgrades-d.rival,upgrades:d.upgrades,net:d.net,lost:d.lost,
      spread:Math.abs(g.repeatDelta.upgrades),netSpread:Math.abs(g.repeatDelta.net)}
  })
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  const positive=['W1N1','W2N2'].every(home=>{
    const samples=rows.filter(r=>r.home===home)
    return samples.some(r=>r.triggered)&&samples.reduce((n,r)=>n+r.margin,0)>0
  })
  const qualified=positive&&sum('upgrades')>sum('spread')&&sum('net')>=-sum('netSpread')&&sum('lost')<=0
  return {...result,qualified,reason:qualified?'retest-long':'hold',rows}
}
function survey(index,through){
  assert([5,7].includes(index))
  const dir=path.join(root,'seat'+index)
  const data=fs.readFileSync(path.join(dir,'events.jsonl'),'utf8').trim().split('\n').slice(0,through/250).map(JSON.parse)
  assert.equal(data.at(-1).tick,through)
  const a=[]
  for(const [i,f] of data.entries()){
    assert.equal(f.tick,(i+1)*250)
    if(f.tick%500)continue
    const {tick,local,upgrade,ground,decay,peak,transfers,cash,hitBy,mode,work}=f
    // Source probe format 1 did not expose individual WORK hit points.
    // Never export the three invalid counters (travel / empty / fed).
    a.push({tick,local,upgrade,ground,decay,peak,transfers,cash,hitBy,mode,work,inbound:f.in||0,outbound:f.out||0})
  }
  return a
}
function boundary(index,tick,job){
  const f=path.join(root,'seat'+index,String(tick))
  const raw=fs.readFileSync(f+'.json')
  const meta=JSON.parse(fs.readFileSync(f+'.meta.json'))
  assert.equal(meta.digest,require('./fork-collect.cjs').hash(raw))
  assert.equal(meta.tick,tick)
  assert.equal(meta.seat,job.seat)
  const db=JSON.parse(raw),table=k=>db.collections.find(c=>c.name===k).data
  const actors=table('users.code')
  const player=actors.find(s=>require('../four/map.cjs').hash(s.modules)===job.hashes[job.seat])
  const text=table('env')[0].data[meta.keys[job.seat]]
  const m=JSON.parse(text),v=m.v13eStatus
  assert.equal(v.tick,tick)
  const objects=table('rooms.objects').filter(o=>o.room===job.home)
  const center=objects.find(o=>o.type==='controller')
  const {x,y}=center
  const stations=objects.filter(o=>Math.max(Math.abs(x-o.x),Math.abs(y-o.y))<=3&&
    (o.type==='energy'||o.type==='creep'&&o.user===player.user&&!o.spawning&&['u','w'].includes(m.creeps[o.name]?.role)))
    .map(o=>({x:o.x-x,y:o.y-y,energy:o.store?.energy||o.energy||0,
      work:o.type==='energy'?null:o.body.filter(b=>b.type==='work'&&b.hits!==0).length}))
  const b=v.homeBudget||{}
  const fleet=m.v13e.fleet16
  const lines=fleet?.tick===tick?fleet.lines.filter(l=>Number.isFinite(l?.goal)).map(l=>({
    goal:l.goal,pile:l.pile,waiting:l.waiting,reason:l.last?.reason
  })):[]
  const actual=objects.filter(o=>o.type==='creep'&&o.user===player.user&&o.spawning)
    .map(o=>({role:m.creeps[o.name]?.role||'other',carry:o.body.filter(b=>b.type==='carry').length,work:o.body.filter(b=>b.type==='work').length}))
  return {tick,center:[x,y],stations,mode:v.decision.mode,reason:v.decision.reason,cap:v.decision.workCap,
    target:b.target,active:b.work,carry:b.carry,goal:b.goal,next:b.next||null,actual,lines,digest:meta.digest}
}
function report(through){
  const result=[5,7].map(index=>{
    const job=require('./pursuit-Long-lock.json').find(x=>x.index===index)
    return {index,seed:job.seed,home:job.home,hashes:job.hashes,through,series:survey(index,through),checkpoints:require('./conversion.cjs').points.filter(t=>t<=through).map(t=>boundary(index,t,job))}
  })
  fs.writeFileSync(path.join(__dirname,'conversion-results.json'),JSON.stringify(result)+'\n')
  console.log(result.map(x=>[x.home,x.series.at(-1)]))
}
if(require.main===module){
  if(process.argv[2]==='survey')report(+process.argv[3])
  else{
    const partial=process.argv.includes('--partial')
    const extra=process.argv.includes('--sweep')?'Sweep':process.argv.includes('--flow')?'Flow':null
    const rows=[3500,8000].flatMap(slot=>aggregate(slot,partial,extra))
    const decisions=(extra?[extra]:['Drain','Spend','Dock','Return']).map(arm=>verdict(rows,arm))
    if(!partial)fs.writeFileSync(path.join(__dirname,extra?'convert-'+extra.toLowerCase()+'.json':'convert-results.json'),JSON.stringify({rows,decisions})+'\n')
    for(const r of rows)console.log(r.home,r.slot,r.rows.map(v=>[v.arm,v.stats.upgrades,v.stats.net,v.bids]),r.delta||'unfinished')
  }
}
module.exports={summarize,analyze,aggregate,survey,verdict}

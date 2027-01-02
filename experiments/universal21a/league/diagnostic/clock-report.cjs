'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {file}=require('./clock-run.cjs'),{build}=require('./clock-build.cjs')
const {hash}=require('../four/map.cjs')
const slot=8000
function read(index,arm,horizon){
  const r=JSON.parse(fs.readFileSync(file(index,slot,arm,horizon),'utf8'))
  const {job,r:game}=require('./pursuit.cjs').build(index,'Charter')
  assert.equal(r.seat,job.seat)
  assert.equal(r.index,index)
  assert.equal(r.code,hash(build(game.modules[r.seat],arm)))
  assert.equal(r.horizon,horizon)
  assert.equal(r.endTime,slot+horizon+1)
  assert.equal(r.engine,'4.4.3')
  assert.equal(r.timeline.length,horizon)
  assert(r.timeline.every((v,i)=>v.t===i+1))
  assert.equal(r.balance.residual,0)
  return r
}
function compare(raw){
  const ref=JSON.parse(fs.readFileSync(require('./yield-run.cjs').file(raw.index,slot,raw.arm),'utf8'))
  assert.equal(ref.code,raw.code)
  assert.equal(ref.digest,raw.digest)
  const first=ref.orders.filter(o=>o.t<=raw.horizon)
  const order=r=>[r.t,r.role,r.price]
  const rows=first.map(order),next=raw.orders.map(order)
  let same=0
  while(same<Math.min(rows.length,next.length)&&JSON.stringify(rows[same])===JSON.stringify(next[same]))same++
  return {match:same,old:rows.length,current:next.length,original:rows[same]||null,changed:next[same]||null}
}
function timeline(raw,from,to){
  return raw.timeline.filter(x=>x.t>=from&&x.t<=to).map(x=>({
    t:x.t,energy:x.energy,available:x.intent?.available,price:x.intent?.price,
    request:x.intent?.role,paid:x.intent?.paid,born:x.born,ready:x.ready,offer:x.offer,
    due:x.due,reason:x.reason,plan:x.plan?.next,work:x.plan?.work,cost:x.plan?.cost,
    goal:x.plan?.target,builder:x.builder,flow:x.flow,prefix:x.prefix,trace:x.trace
  }))
}
function review(r){
  const a=r.balance
  const unfilled=timeline(r,1,r.horizon).filter(o=>o.request&&!o.born)
  const vacancies=r.timeline.filter(x=>x.trace)
  const workers=r.orders.filter(x=>x.role==='u').map(o=>o.t)
  const truck=r.orders.filter(x=>x.role==='rc').reduce((s,x)=>s+x.price,0)
  return {index:r.index,arm:r.arm,digest:r.digest,code:r.code,horizon:r.horizon,workers,truck,
    net:a.net,other:a.other,up:a.upgrades,delivered:a.delivered,spawn:a.spawn,army:a.army,loss:a.lost,decay:a.decay,
    correction:a.correction,change:a.change,regen:a.regen,unfilled,
    held:r.timeline.filter(x=>x.held).map(x=>[x.t,x.born,x.intent?.paid||0]),
    defer:vacancies.length,first:vacancies[0]?.t??null,
    choices:vacancies.reduce((n,v)=>{const k=v.born||'wait';n[k]=(n[k]||0)+1;return n},{})}
}
function audits(){
  const first=read(7,'Base',200),dry=read(7,'Dry',850),sink=read(4,'Sink',500)
  assert.equal(first.digest,dry.digest)
  // The report describes a specific divergence. Reject mismatched replays
  // instead of quietly reusing the explanation on new data.
  for(const r of [first,dry]){
    const a=r.timeline[141],b=r.timeline[142]
    assert.deepEqual([a.plan.next,a.plan.cost,a.plan.work,a.plan.target,b.energy,b.intent.available],
      ['u',700,10,15,700,700])
  }
  assert.deepEqual([first.timeline[142].born,first.timeline[142].intent.paid],['u',700])
  assert.deepEqual([dry.timeline[142].born,dry.timeline[142].intent.paid],['rc',500])
  assert.deepEqual(dry.orders.filter(o=>o.role==='u').map(o=>o.t),[116])
  assert.equal(compare(dry).match,26)
  assert.equal(compare(dry).changed[0],723)
  const rejected=sink.timeline.filter(o=>o.intent&&!o.born)
  assert.equal(rejected.length,4)
  for(const v of rejected){
    assert.deepEqual(v.flow,[['b',-50]])
    assert(v.energy>=v.intent.price&&v.intent.available<v.intent.price)
    assert.equal(v.intent.paid,0)
  }
  const tests=[first,dry,sink].map(r=>({...review(r),compare:compare(r)}))
  return {tests,events:[first,dry].map(r=>timeline(r,116,170))}
}
function finish(data){
  const variants=[[7,'Window'],[7,'DryWindow'],[4,'Window'],[4,'DryWindow'],[4,'Escrow'],[4,'SinkEscrow'],[4,'DryWindowEscrow']]
  const results=variants.map(([i,a])=>read(i,a,1500))
  for(const r of results){
    const ref=data.tests.find(t=>t.index===r.index)
    assert.equal(r.digest,ref.digest)
    assert.equal(r.horizon,1500)
  }
  data.experiments=results.map(review)
  const old=read(4,'Sink',500)
  const s=results.find(r=>r.arm==='SinkEscrow')
  data.conflicts=old.timeline.filter(v=>v.intent&&!v.born).map(v=>{
    const after=s.timeline[v.t-1]
    return {t:v.t,bank:v.energy,available:v.intent.available,bill:v.intent.price,
      request:v.intent.role,flow:v.flow,held:!!after.held,settled:after.born,
      sameBefore:v.energy===after.energy&&v.intent.role===after.intent?.role&&v.intent.price===after.intent?.price}
  })
  // Only the first divergence is a direct same-state intervention.
  data.firstChange=old.timeline.find((v,i)=>JSON.stringify(v.intent)!==JSON.stringify(s.timeline[i].intent)||
    JSON.stringify(v.flow)!==JSON.stringify(s.timeline[i].flow))?.t??null
  return data
}
function publish(data){
  fs.writeFileSync(path.join(__dirname,'clock-results.json'),JSON.stringify(data)+'\n')
}
module.exports={read,compare,timeline,review,audits,publish,finish}
if(require.main===module){
  const data=audits()
  if(process.argv.includes('--finish'))finish(data)
  for(const r of data.tests)console.log(r.arm,r.compare,r.workers,r.unfilled.length)
  console.log(data.events.map(group=>group.find(x=>x.t===143)))
  publish(data)
}

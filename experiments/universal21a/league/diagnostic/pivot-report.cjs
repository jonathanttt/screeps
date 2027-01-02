'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {file,plan}=require('./pursuit.cjs'),{paired}=require('./greed-report.cjs')
const {collect}=require('./return-screen.cjs'),{read}=require('../engine/score.cjs')
const seats=[3,4]
const control=i=>require('./pursuit-Clear-lock.json').find(x=>x.index===i)
function lock(){
  const jobs=plan('Pivot')
  for(const j of jobs)paired(control(j.index),j)
  require('./pool.cjs').saveOnce('pursuit-Pivot-lock.json',jobs)
  return jobs
}
function verify(p,orders,last){
  assert(p&&p.changes>=p.paid.length&&p.offers>=p.changes)
  const births=orders.filter(o=>['rm','rc','rv'].includes(o.role)&&o.tick<last)
  assert.equal(new Set(p.paid.map(e=>e.t)).size,p.paid.length)
  for(const e of p.paid){
    assert(e.to!==e.from&&e.fresh>=0&&e.fresh<=300&&e.paid>e.back)
    assert(births.some(b=>b.tick===e.t&&b.target===e.to&&b.cost===e.cost&&
      b.role===e.role&&b.line===(e.line||null)))
  }
  return p.paid.reduce((s,e)=>s+e.cost,0)
}
function auditChanges(before,d,j){
  const {ledger}=require('./restart-window.cjs')
  const {sample}=require('./reach-report.cjs')
  const rooms=ledger(d.pursuit)
  // Include events from the destination room, not just the new vehicle.
  // Overlapping windows must never be added together as a return.
  const items=d.pivot.paid
  const room=(name,t,end)=>{
    const r=rooms.find(x=>x.name===name)
    const count=events=>(events||[]).reduce((s,[n,v])=>s+(n>=t&&n<end?v:0),0)
    return {credit:count(r?.receipts),paid:count(r?.bills),entries:r?.entries.filter(n=>n>=t&&n<end).length||0}
  }
  const windows=items.map(o=>{
    const end=Math.min(j.ticks+1,o.t+1500)
    return {t:o.t,ticks:end-o.t,old:room(o.from,o.t,end),next:room(o.to,o.t,end)}
  })
  if(!items.length||items[0].t<=50)return {windows,opening:null}
  const t=50*Math.floor((items[0].t-1)/50)
  const a=sample(before,j.seat,t),b=sample(d,j.seat,t)
  return {windows,opening:{t,score:b.score-a.score,net:b.net-a.net,delivered:b.delivered-a.delivered}}
}
function evaluate(j){
  const c=control(j.index)
  paired(c,j)
  const before=collect(c),after=collect(j)
  const d=read(file(j.id)),p=d.pivot,cost=verify(p,d.pursuit.orders,j.ticks)
  const delta=Object.fromEntries(['score','net','up','loss','delivered','field','army'].map(k=>
    [k,after.stages.at(-1)[k]-before.stages.at(-1)[k]]))
  return {index:j.index,seed:j.seed,home:j.home,offers:p.offers,changes:p.changes,confirmed:p.paid,
    ...auditChanges(read(file(c.id)),d,j),cost,delta,before:before.result,after:after.result,
    lead:100*after.result.score/(after.stages.at(-1).score-after.result.score)}
}
function report(partial){
  const rows=require('./pursuit-Pivot-lock.json').filter(j=>seats.includes(j.index)&&(!partial||fs.existsSync(file(j.id)))).map(evaluate)
  if(!partial){
    assert.equal(rows.length,seats.length)
    fs.writeFileSync(path.join(__dirname,'pivot-results.json'),JSON.stringify(rows)+'\n')
  }
  return rows
}
if(require.main===module){
  const [task,lane,index]=process.argv.slice(2)
  if(task==='lock')console.log(lock().map(j=>j.id))
  else if(task==='run'){
    assert(seats.includes(+index))
    const j=require('./pursuit-Pivot-lock.json').find(j=>j.index===+index)
    require('./fork-queue.cjs').queue([{key:j.id,script:'pursuit.cjs',args:['run',j.index,'Pivot'],done:file(j.id)}],1,+lane)
      .catch(e=>{console.error(e);process.exitCode=1})
  }else console.log(report(task==='--partial'))
}
module.exports={lock,verify,evaluate,report}

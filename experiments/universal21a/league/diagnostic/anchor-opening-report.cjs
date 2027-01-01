'use strict'
const assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
const {measures}=require('../../v22/publish.cjs')
const {file,plan}=require('./anchor-opening.cjs')
function summarize(job,d){
  const {arm,repeat,p,home}=job
  validate({...job,id:job.key,versions:['Dividend','Pace','Harbor','Test'+arm]},d,true)
  assert.deepEqual(d.players.map(a=>a.hash),job.hashes)
  assert.equal(d.rooms[d.players[p].room],home)
  assert.match(d.before,/^[0-9a-f]{64}$/)
  assert.equal(d.frames.length,81)
  const sample=tick=>{
    const k=tick/50,f=d.frames[k],m=measures(d.frames,k,p),s=f.scores[p]
    const lost=f.account.combat.reduce((sum,row,a)=>sum+(a===p?0:row[p].lostCost),0)
    const {score,delivered,military,upgrades}=m
    const {blocked,relieved,pause,rescues,divert,paid}=f.switchI.league[p].anchor
    return {tick,mined:s.remoteHarvest,delivered,upgrades,military,lost,score,blocked,relieved,pause,rescues,divert,paid}
  }
  const first=i=>d.armTrace.find(([,c])=>Number(c.split('/')[i])>0)?.[0]??null
  const orders=d.births.filter(a=>a[1]==='rm')
  const end=sample(job.ticks)
  // Post-hoc window starts after the first incapacitation in the original match.
  // Target of an order is not guaranteed to be where a soldier fights.
  const byRoom=['W3N4','W4N3'].map(room=>{
    const spend=d.births.filter(([t,r,s])=>t>872&&t<=1500&&r==='intercept'&&s===room)
      .reduce((n,a)=>n+a[3],0)
    const next=orders.find(([t,,s])=>t>872&&s===room)?.[0]??null
    const mined=d.frames.at(-1).scores[p].rooms[room]||0
    return {room,spend,next,mined}
  })
  assert(orders.every(a=>[300,350,450,650].includes(a[3])))
  const eligible=orders.find(a=>a[3]>300)?.[0]??null
  assert.deepEqual(d.armTrace.at(-1)[1].split('/').map(Number),
    [end.relieved,end.pause,end.rescues,end.divert,end.paid])
  return {arm,repeat,path:d.before,firstRelief:first(0),firstPause:first(1),
    miners:orders.length,orders,byRoom,eligible,early:sample(900),mid:[1000,1500,2000,3000].map(sample),end}
}
function report(){
  const jobs=plan()
  assert.deepEqual(jobs,require('./anchor-opening-lock.json'))
  const runs=jobs.map(j=>summarize(j,read(file(j.key))))
  const {seed,rotation,home}=jobs[0]
  return {seed,rotation,home,paths:new Set(runs.map(r=>r.path)).size,runs:runs.sort((a,b)=>a.arm.localeCompare(b.arm)||a.repeat-b.repeat)}
}
if(require.main===module){
  const result=report()
  require('./pool.cjs').saveOnce('anchor-opening-results.json',result)
  console.table(result.runs.map(r=>({arm:r.arm,rep:r.repeat,path:r.path.slice(0,8),mines:r.miners,...r.end})))
}
module.exports={report,summarize}

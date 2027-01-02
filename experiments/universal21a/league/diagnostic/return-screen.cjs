'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {validate}=require('../four/publish.cjs'),{read}=require('../engine/score.cjs')
const {sample}=require('./reach-report.cjs'),{file}=require('./pursuit.cjs')
const stages=[4000,6000,8000,10000,12000,15000,20000]
function screen(credit,field,army){
  // Cash pressure only. It ignores the resale value of surviving units,
  // infrastructure, and effects on a rival. Do not equate it with profit.
  const direct=credit-field,all=direct-army
  return {direct,all,flag:direct<0?'field':all<0?'combined':'covered'}
}
function collect(job){return collectRecord(job,read(file(job.id)))}
function collectRecord(job,record){
  const d=validate(job,record,true),i=job.seat
  assert.deepEqual(d.players.map(p=>p.hash),job.hashes)
  assert.equal(d.recorded,20000)
  const stagesData=stages.map(t=>{
    const p=sample(d,i,t),f=d.frames[t/50]
    const orders=d.pursuit.orders.filter(o=>o.tick<=t)
    const total=fn=>orders.filter(fn).reduce((s,o)=>s+o.cost,0)
    assert.equal(total(()=>true),p.spawn)
    const field=total(o=>['rm','rc','rv'].includes(o.role))
    const army=total(o=>o.role==='intercept')
    assert.equal(army,p.military)
    assert.equal(total(o=>o.role==='rc'),p.truck)
    const press=total(o=>o.press)
    const credit=d.pursuit.credits.reduce((s,[n,,v])=>s+(n<=t?v:0),0)
    const seen=screen(credit,field,army)
    const real=screen(p.delivered,field,army)
    return {t,credit,field,army,press,seen,real,delivered:p.delivered,score:p.score,up:p.upgrades,
      net:p.net,loss:p.lost,work:f.cost[i].workTicks,used:f.cost[i].usedWork}
  })
  // Result labels are appended only after classifying each prefix. No
  // opponent identities, future receipts or omniscient rankings in screen().
  const others=d.players.map((p,j)=>j===i?null:{...sample(d,j,20000),name:p.version})
    .filter(Boolean).sort((a,b)=>b.score-a.score)
  const o=others[0],s=stagesData.at(-1)
  const result={opponent:o.name,score:s.score-o.score,up:s.up-o.upgrades,
    net:s.net-o.net,army:s.army-o.military,delivery:s.delivered-o.delivered}
  return {index:job.index,seed:job.seed,home:job.home,variant:job.variant,result,stages:stagesData}
}
function report(games){
  return stages.map((t,k)=>{
    const seen=games.filter(g=>g.stages[k].seen.flag!=='covered')
    const losses=games.filter(g=>g.result.score<0)
    const caught=seen.filter(g=>g.result.score<0)
    return {t,losses:losses.length,flagged:seen.length,caught:caught.length,
      missed:losses.length-caught.length,falseAlarms:seen.length-caught.length,
      disputed:games.filter(g=>g.stages[k].seen.flag!==g.stages[k].real.flag).length}
  })
}
if(require.main===module){
  const extra=process.argv.includes('--clear')
  const jobs=(extra?['Clear']:['Long','Greed']).flatMap(v=>require('./pursuit-'+v+'-lock.json'))
  const partial=process.argv.includes('--partial')
  const games=jobs.filter(j=>!partial||fs.existsSync(file(j.id))).map(collect)
  const rows=report(games)
  for(const g of games){
    const p=g.stages.find(s=>s.t===10000)
    console.log(g.variant,g.index,g.result.opponent,g.result.score,p.seen.all,p.real.all,g.stages.at(-1).real.all)
  }
  console.table(rows)
  if(!partial)fs.writeFileSync(path.join(__dirname,extra?'return-clear.json':'return-screen.json'),JSON.stringify({games,rows})+'\n')
}
module.exports={screen,collect,collectRecord,report}

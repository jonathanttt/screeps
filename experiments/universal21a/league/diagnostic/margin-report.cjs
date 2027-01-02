'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {file,plan}=require('./pursuit.cjs'),{collect}=require('./return-screen.cjs')
const {paired}=require('./greed-report.cjs'),{read}=require('../engine/score.cjs')
const first=[3,4]
function roster(){
  const jobs=plan('Margin')
  require('./pool.cjs').saveOnce('pursuit-Margin-lock.json',jobs)
  for(const j of jobs)paired(require('./pursuit-Clear-lock.json').find(c=>c.index===j.index),j)
  return jobs
}
// A fresh engine run may diverge before either army policy differs.
// Never attribute the head start to Margin or call the remainder causal.
function split(before,after){
  const fields=['score','up','net','loss','army','field','delivered','press']
  const values=fn=>Object.fromEntries(fields.map(k=>[k,fn(k)]))
  function at(t){
    const [a,b]=[before,after].map(g=>g.stages.find(s=>s.t===t))
    assert(a&&b)
    return values(k=>{
      assert(Number.isFinite(a[k])&&Number.isFinite(b[k]))
      return b[k]-a[k]
    })
  }
  const opening=at(8000),delta=at(20000)
  return {opening,delta,later:values(k=>delta[k]-opening[k])}
}
function finish(d,i){
  const {sample}=require('./reach-report.cjs')
  const {ledger}=require('./restart-window.cjs')
  const t=17000,end=20000
  const first=sample(d,i,t),last=sample(d,i,end)
  const delta=Object.fromEntries(['net','delivered','score','upgrades','lost','military','mined'].map(k=>[k,last[k]-first[k]]))
  const frames=d.frames.filter(f=>f.tick>end-1500)
  assert.equal(frames.length,30)
  const presence=room=>d.players.map((p,k)=>({name:p.version,
    count:frames.filter(f=>f.creeps.some(c=>c[0]===k&&d.rooms[c[1]]===room&&c[4]==='rm')).length}))
  const rooms=ledger(d.pursuit).map(r=>({
    miners:presence(r.name),
    room:r.name,entries:r.entries.filter(n=>n>t).length,
    credit:r.receipts.reduce((s,[n,v])=>s+(n>t?v:0),0),
    spent:r.bills.reduce((s,[n,v])=>s+(n>t?v:0),0)
  }))
  const opponents=d.players.flatMap((o,j)=>j===i?[]:[{name:o.version,
    lost:d.frames.at(-1).account.combat[j][i].lostCost-d.frames[t/50].account.combat[j][i].lostCost}])
  assert.equal(opponents.reduce((s,o)=>s+o.lost,0),delta.lost)
  return {t,end,delta,rooms,opponents}
}
function evaluate(job){
  const base=require('./pursuit-Clear-lock.json').find(c=>c.index===job.index)
  paired(base,job)
  const before=collect(base),after=collect(job)
  const d=read(file(job.id))
  const time=t=>d.frames[t/50].switchI.league[job.seat].margin
  const first=time(8050),final=time(20000)
  assert.equal(first.missing,false)
  assert.equal(final.missing,false)
  const balance=after.stages.find(x=>x.t===8000).seen.all
  assert.equal(first.first,balance)
  assert.equal(first.tight,balance<0)
  // The AI at time t sees the result of t-1, including actual orders only.
  const orders=d.pursuit.orders.filter(o=>o.tick<20000)
  const cost=roles=>orders.reduce((s,o)=>s+(roles.includes(o.role)?o.cost:0),0)
  assert.equal(final.field,cost(['rm','rc','rv']))
  assert.equal(final.army,cost(['intercept']))
  assert.equal(final.credit,d.pursuit.credits.reduce((s,[t,,v])=>s+(t<20000?v:0),0))
  const stages=split(before,after)
  const tail={clear:finish(read(file(base.id)),job.seat),margin:finish(d,job.seat)}
  const pressed=g=>g.stages.at(-1).press-g.stages.find(s=>s.t===8000).press
  const pressCost={clear:pressed(before),margin:pressed(after)}
  assert.equal(pressCost.margin-pressCost.clear,stages.later.press)
  const margin=g=>100*g.result.score/(g.stages.at(-1).score-g.result.score)
  return {index:job.index,home:job.home,seed:job.seed,first,final,
    changed:final.skips+final.redirects>0,...stages,pressCost,tail,previous:before.result.opponent,before:margin(before),after:margin(after),opponent:after.result.opponent}
}
function report(partial=false){
  const jobs=require('./pursuit-Margin-lock.json')
  const rows=[]
  for(const index of first){
    const j=jobs.find(a=>a.index===index)
    if(partial&&!fs.existsSync(file(j.id)))continue
    rows.push(evaluate(j))
  }
  if(!partial)fs.writeFileSync(path.join(__dirname,'margin-results.json'),JSON.stringify(rows)+'\n')
  return rows
}
if(require.main===module){
  const [task,slot,i]=process.argv.slice(2)
  if(task==='lock')console.log(roster().map(j=>j.id))
  else if(task==='run'){
    const j=require('./pursuit-Margin-lock.json').find(x=>x.index===+i)
    assert(j&&first.includes(j.index))
    require('./fork-queue.cjs').queue([{key:j.id,script:'pursuit.cjs',args:['run',j.index,'Margin'],done:file(j.id)}],1,+slot)
      .catch(e=>{console.error(e);process.exitCode=1})
  }else console.log(report(task==='--partial'))
}
module.exports={roster,evaluate,report,split}

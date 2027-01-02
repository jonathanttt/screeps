'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {plan,file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
const {paired}=require('./greed-report.cjs'),{collect}=require('./return-screen.cjs')
const history=require('./long-results.json')
const base=i=>require('./pursuit-Clear-lock.json').find(j=>j.index===i)
function hardSeats(){
  assert.deepEqual(history.map(x=>x.variant),['Long','Greed','Clear'])
  const result=history[0].rows.map(r=>r.index).filter(i=>history.every(v=>{
    const [x,y]=v.rows.find(r=>r.index===i).data.at(-1)
    return x.score<=y.score
  }))
  assert.deepEqual(result,[1,3,4,7])
  return result
}
function lock(){
  const jobs=plan('Guard')
  for(const j of jobs)paired(base(j.index),j)
  require('./pool.cjs').saveOnce('pursuit-Guard-lock.json',jobs)
  return hardSeats()
}
function tasks(seats){
  assert(seats.length&&seats.every(i=>hardSeats().includes(i)))
  return seats.map(index=>{
    const j=require('./pursuit-Guard-lock.json').find(j=>j.index===index)
    paired(base(index),j)
    return {key:j.id,script:'pursuit.cjs',args:['run',index,'Guard'],done:file(j.id)}
  })
}
function assess(job){
  const c=base(job.index)
  paired(c,job)
  const before=collect(c),after=collect(job)
  const raw=read(file(job.id)),armed=raw.pursuit.orders.filter(o=>o.guard)
  const {sample}=require('./reach-report.cjs')
  const at=armed.length?Math.floor((armed[0].tick-1)/50)*50:null
  const preDelta=at==null?null:sample(raw,job.seat,at).score-sample(read(file(c.id)),job.seat,at).score
  for(const o of armed){
    assert.equal(o.cost,500)
    assert.deepEqual(o.parts.slice().sort(),['heal','move','move','ranged_attack'])
  }
  const a=before.stages.at(-1),b=after.stages.at(-1)
  const delta=Object.fromEntries(['net','score','army','loss','up','delivered'].map(k=>[k,b[k]-a[k]]))
  const pct=(g,s)=>100*g.result.score/(s.score-g.result.score)
  return {index:job.index,seed:job.seed,home:job.home,armed:armed.length,first:armed[0]?.tick??null,
    at,preDelta,previous:pct(before,a),margin:pct(after,b),opponent:after.result.opponent,delta,before:a,after:b}
}
function report(partial){
  const jobs=require('./pursuit-Guard-lock.json').filter(j=>hardSeats().includes(j.index))
  const rows=jobs.filter(j=>!partial||fs.existsSync(file(j.id))).map(assess)
  if(!partial){
    assert.equal(rows.length,4)
    fs.writeFileSync(path.join(__dirname,'guard-results.json'),JSON.stringify(rows)+'\n')
  }
  return rows
}
if(require.main===module){
  const [task,lane,...seats]=process.argv.slice(2)
  if(task==='lock')console.log(lock())
  else if(task==='run')require('./fork-queue.cjs').queue(tasks(seats.map(Number)),1,+lane).catch(e=>{console.error(e);process.exitCode=1})
  else console.log(report(task==='--partial'))
}
module.exports={hardSeats,tasks,assess,report}

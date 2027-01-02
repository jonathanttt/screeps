'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {arms,apply}=require('./escort.cjs'),{file}=require('./convert-run.cjs')
const {hash}=require('../four/map.cjs'),{patch}=require('./convert-build.cjs')
const {summarize}=require('./convert-report.cjs')
const index=7,slot=8000,horizon=1500
function tasks(names){
  assert(names.length&&names.every(a=>arms.includes(a)))
  return names.map(arm=>({script:'convert-run.cjs',args:[index,slot,arm],key:'Escort-'+arm,done:file(index,slot,arm)}))
}
function inspect(r,ref,code){
  const p={index,slot,horizon,arm:r.arm,code}
  for(const k of ['digest','home','seed','seat'])p[k]=ref[k]
  const out=summarize(r,p)
  assert.equal(ref.initial,r.initial)
  const subset=r.guards.filter(g=>g.cap===600||g.cap===650)
  for(const g of r.guards){
    assert(r.orders.some(o=>o.t===g.t&&o.price===g.price&&o.role==='intercept'))
    assert(g.here<=g.onDuty&&g.last<=horizon)
    if(r.arm.startsWith('Medic')&&[600,650].includes(g.cap))assert.equal(g.heal,1)
  }
  const cohort=subset.filter(g=>g.t+300<=horizon)
  const {net,upgrades,army,delivered,lost,rival}=out.stats
  return {arm:r.arm,code,net,upgrades,army,delivered,lost,rival,orders:subset.length,
    pure:subset.filter(g=>!g.heal).length,mature:cohort.length,alive300:cohort.filter(g=>g.last>=g.t+300).length,
    cohort:subset}
}
function report(partial){
  const {r,job}=require('./pursuit.cjs').build(index,'Long')
  const base=patch(r.modules[job.seat],'ClearLong')
  const read=a=>JSON.parse(fs.readFileSync(file(index,slot,a)))
  const ref=read('ClearLong')
  assert.equal(hash(base),ref.code)
  assert.equal(ref.digest,require('./scratch/conversion/seat7/8000.meta.json').digest)
  const rows=[]
  for(const arm of arms){
    if(partial&&!fs.existsSync(file(index,slot,arm)))continue
    const raw=read(arm)
    assert.equal(raw.arm,arm)
    rows.push(inspect(raw,ref,hash(apply(base,arm))))
  }
  const out={seed:ref.seed,slot,index,horizon,digest:ref.digest,initial:ref.initial,home:ref.home,rows}
  if(!partial){
    assert.equal(rows[0].code,rows[2].code)
    assert.equal(rows[1].code,rows[3].code)
    assert.notEqual(rows[0].code,rows[1].code)
    fs.writeFileSync(path.join(__dirname,'escort-results.json'),JSON.stringify(out)+'\n')
  }
  return rows
}
if(require.main===module){
  const [task,lane,...list]=process.argv.slice(2)
  if(task==='run')require('./fork-queue.cjs').queue(tasks(list),1,+lane).catch(e=>{console.error(e);process.exitCode=1})
  else console.table(report(task==='--partial').map(({code,cohort,...row})=>row))
}
module.exports={report,tasks,inspect}

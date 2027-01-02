'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {file}=require('./convert-run.cjs'),{slot,horizon}=require('./skim-run.cjs')
const {balance}=require('./room-cash.cjs'),{build}=require('./skim-build.cjs')
const {hash}=require('../four/map.cjs')
const arms=['Survey','Bulk','Skim','Plain']
function tasks(names){
  assert(names.length&&names.every(a=>arms.includes(a)))
  return names.flatMap(arm=>[7,5].map(i=>({script:'skim-run.cjs',args:[i,arm],
    key:'Cash-'+i+'-'+arm,done:file(i,slot,arm)})))
}
function report(index,partial=false,variants=['Survey','Bulk']){
  const {r,job}=require('./pursuit.cjs').build(index,'Long')
  const old=require('./sortie-results.json').find(g=>g.index===index)
  assert.equal(old.slot,slot)
  assert.equal(old.horizon,horizon)
  const rows=[]
  for(const arm of variants){
    const dest=file(index,slot,arm)
    if(partial&&!fs.existsSync(dest))continue
    const raw=JSON.parse(fs.readFileSync(dest))
    const code=hash(build(r.modules[job.seat],arm))
    const expected={index,arm,slot,horizon,code,seed:job.seed,engine:'4.4.3',seat:job.seat,
      digest:old.digest,home:job.home,endTime:slot+horizon+1,initial:old.rows[0].initial}
    for(const [k,v] of Object.entries(expected))assert.equal(raw[k],v,k)
    assert.deepEqual(raw.frames.map(x=>x.t),Array.from({length:horizon/50+1},(_,k)=>k*50))
    const all=balance(raw)
    const self=all[raw.seat],others=all.filter(o=>o!==self)
    if(arm!=='Skim')assert.equal(self.extra.orders,0)
    if(arm!=='Bulk')assert.equal(self.batched,0)
    if(arm==='Plain')assert.equal(code,old.rows[0].code)
    rows.push({arm,code,self,others})
  }
  return {index,seed:job.seed,home:job.home,digest:old.digest,slot,horizon,
    controls:old.rows.slice(0,2).map(r=>r.self),rows}
}
if(require.main===module){
  const opts=process.argv.slice(2)
  if(opts[0]==='run')require('./fork-queue.cjs').queue(tasks(opts.slice(2)),1,+opts[1]).catch(e=>{console.error(e);process.exitCode=1})
  else{
    const partial=opts.includes('--partial')
    const runs=[7,5].map(i=>report(i,partial,partial?arms:undefined))
    for(const g of runs)for(const {arm,self:s} of g.rows){
      console.log(g.home,arm,s.skim?.opportunities,s.batched,s.net,s.upgrades,s.loss.mine,s.decay,s.residual)
    }
    if(!partial)fs.writeFileSync(path.join(__dirname,'skim-results.json'),JSON.stringify(runs)+'\n')
  }
}
module.exports={tasks,report}

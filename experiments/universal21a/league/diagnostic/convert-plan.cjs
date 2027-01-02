'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {root}=require('./conversion.cjs'),{file,horizon}=require('./convert-run.cjs')
const {patch}=require('./convert-build.cjs'),{hash}=require('../four/map.cjs')
const arms=['Base','Dock','Drain','Spend','Repeat']
function plan(slot,extra=null){
  assert([null,'Flow','Sweep'].includes(extra))
  assert([3500,8000].includes(slot))
  return [5,7].flatMap(index=>{
    const {job,r}=require('./pursuit.cjs').build(index,'Long')
    const meta=require(path.join(root,'seat'+index,slot+'.meta.json'))
    assert.equal(meta.index,index)
    assert.equal(meta.tick,slot)
    assert.equal(meta.seat,job.seat)
    assert.equal(meta.engine,'4.4.3')
    const original=r.modules[job.seat]
    return (extra?[extra]:slot===8000?[...arms,'Return']:arms).map(arm=>({
      index,slot,horizon,arm,digest:meta.digest,seat:job.seat,home:job.home,
      original:job.hashes[meta.seat],code:hash(patch(original,arm)),seed:job.seed
    }))
  })
}
function tasks(slot,extra=null){
  return plan(slot,extra).map(({index,arm})=>({script:'convert-run.cjs',key:'Convert-'+index+'-'+slot+'-'+arm,
    args:[index,slot,arm],done:file(index,slot,arm)}))
}
if(require.main===module){
  const extra=process.argv[3]||null
  const jobs=(process.argv[2]==='both'?[3500,8000]:[+process.argv[2]]).flatMap(slot=>tasks(slot,extra))
  require('./fork-queue.cjs').queue(jobs,1,+(process.argv[4]??2)).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={tasks,plan,arms}

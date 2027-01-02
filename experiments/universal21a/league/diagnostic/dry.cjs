'use strict'
const assert=require('node:assert/strict')
const {build,file}=require('./pursuit.cjs'),{paired}=require('./greed-report.cjs')
function lock(variant='Dry'){
  assert(['Dry','DryWindow'].includes(variant))
  const entries=[1,3,4,7].map(i=>build(i,variant).job)
  for(const j of entries){
    const prev=(variant==='Dry'?require('./pursuit-Charter-lock.json'):require('./pursuit-Dry-lock.json')).find(k=>k.index===j.index)
    paired(prev,j)
    assert.equal(j.ticks,20000)
    assert.notEqual(j.hashes[j.seat],prev.hashes[j.seat])
  }
  assert.equal(new Set(entries.map(j=>j.normalized[3])).size,1)
  require('./pool.cjs').saveOnce('pursuit-'+variant+'-lock.json',entries)
  return entries.map(j=>[j.index,j.home,j.hashes[j.seat].slice(0,10)])
}
function tasks(indices,variant='Dry'){
  assert(['Dry','DryWindow'].includes(variant))
  assert(indices.length&&new Set(indices).size===indices.length)
  return indices.map(i=>{
    const j=require('./pursuit-'+variant+'-lock.json').find(o=>o.index===i)
    assert(j)
    return {key:j.id,script:'pursuit.cjs',args:['run',i,variant],done:file(j.id)}
  })
}
module.exports={lock,tasks}
if(require.main===module){
  const [cmd,offset,...indices]=process.argv.slice(2)
  if(cmd==='window')console.log(lock('DryWindow'))
  else if(cmd==='race')require('./fork-queue.cjs').queue(tasks([4,7,3,1],'DryWindow'),4).catch(e=>{console.error(e);process.exitCode=1})
  else if(cmd==='lock')console.log(lock())
  else if(cmd==='queue')require('./fork-queue.cjs').queue(tasks(indices.map(Number)),1,+offset).catch(e=>{console.error(e);process.exitCode=1})
}

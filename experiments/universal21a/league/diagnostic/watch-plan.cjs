'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {dir,jobs}=require('./watch-collect.cjs')
const {base,hash}=require('./fork-collect.cjs')
const file=k=>path.join(base,k+'.json')
const read=k=>fs.readFileSync(path.join(__dirname,k),'utf8').replaceAll('\r\n','\n')
const arms=['Anchor','Watch','Harbor']
function patch(old){
  const m={...old,watchGuard:read('watch-policy.js')}
  function edit(k,a,b){
    assert.equal(m[k].split(a).length,2)
    m[k]=m[k].replace(a,()=>b)
    new Function('require','module',m[k])
  }
  for(const k of ['u18remote','he_u18remote']){
    const marker="require('anchor').record(ctl,c,now)"
    edit(k,marker,`if(!c.memory.anchorAt)require('watchGuard').alarm(
     Memory.watchGuard||={hit:{},alarms:0,changes:0,covered:0,redirect:0,release:0},c.memory,now)
   `+marker)
  }
  edit('block'," const pivot=require('wedge').plan"," const normal=require('wedge').plan")
  edit('block',' flank.active=pivot',` const pivot=require('watchGuard').plan(Memory.watchGuard,now,normal,book,visible,own,
   Memory.v13e?.outposts||{},force,remote.policy==='recall')
 flank.active=pivot`)
  return m
}
function plan(){
  const fingerprint=hash(['watch-collect.cjs','watch-world.cjs','watch-plan.cjs','watch-policy.js',
    'watch-run.cjs','control-meter.cjs','fork-run.cjs'].map(read).join('\n'))
  const entries=[]
  for(const index of [6,4,7,5,1,2,0,3]){
    const {tag,slot,tick,digest,seed,rotation,seat,home,initial,engine}=require(path.join(dir(index),'0.meta.json'))
    const j=jobs[index]
    assert.equal(seed,j.seed)
    assert.equal(rotation,j.rotation)
    assert.equal(j.roles[3],seat)
    assert.equal(engine,'4.4.3')
    if(!initial.length){assert.equal(tick,5000);continue}
    assert.equal(hash(fs.readFileSync(path.join(dir(index),'0.json'))),digest)
    entries.push({index,tag,slot,tick,digest,seed,rotation,seat,home,initial,engine,fingerprint,horizon:1000})
  }
  const out=[]
  for(const repeat of [1,2])for(const [i,job] of entries.entries())for(let k=0;k<arms.length;k++){
    const arm=arms[(i+repeat+k-1)%arms.length]
    out.push({...job,arm,repeat,key:['guard',job.index,arm,repeat].join('-')})
  }
  return out
}
function tasks(){
  const list=plan()
  assert(list.length>0)
  require('./pool.cjs').saveOnce('watch-lock.json',list)
  return list.map(({key})=>({key,script:'watch-run.cjs',args:[key],done:file(key)}))
}
if(require.main===module)require('./fork-queue.cjs').queue(tasks(),4).catch(e=>{console.error(e);process.exitCode=1})
module.exports={plan,file,patch,arms}

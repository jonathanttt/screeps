'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {base,hash}=require('./fork-collect.cjs'),{cases}=require('./fork-plan.cjs')
const arms=['Base','Repeat','Claim','Guard','Pair'],horizon=1500
const read=k=>fs.readFileSync(require.resolve('./'+k),'utf8').replaceAll('\r\n','\n')
const output=key=>path.join(base,'control-'+key+'.json')
function patch(original){
  const m={...original,control:read('control-policy.js')}
  function edit(k,a,b){
    assert.equal(m[k].split(a).length,2,k+' '+a)
    m[k]=m[k].replace(a,()=>b)
  }
  for(const k of ['u18remote','he_u18remote']){
    edit(k,'  info.value=best',`  if(Memory.control.claim&&ready&&policy==='open'&&reach&&cap>=650&&
    !sp.spawning&&sp.room.energyAvailable>=650&&!j.hold&&!j.floor&&!j.coverBid&&
    healthy('c')>=2&&healthy('u')&&j.work>=8&&state.delivered-state.reinvest>=650){
    require('control').book({name,room,info,team,now,all,guard,power,bids})
  }
  info.value=best`)
    edit(k,' const commit=()=>{\n  const rc=sp.spawnCreep',` if(reason==='control')memory.control=true
 const commit=()=>{
  const rc=sp.spawnCreep`)
    edit(k,' if(a.lease)require',` if(a.reason==='control'){
   const ctr=Memory.control
   ctr.paid++
   ;(ctr.rest||={})[a.room]=a.at+500
 }
 if(a.lease)require`)
  }
  edit('block',' const bids=[]',` const pin=Memory.control.guard&&require('control').guard(force,visible,
   Memory.v13e?.outposts?.rooms||{},pivot,now,power)
 const bids=[]`)
  edit('block',"require('picket').field(force,","require('picket').field(pin?force.filter(c=>c!==pin):force,")
  edit('block','const engaged=raiding','const engaged=c===pin||raiding')
  return m
}
function init(arm){
  assert(arms.includes(arm))
  return {claim:['Claim','Pair'].includes(arm),guard:['Guard','Pair'].includes(arm),moves:0,bids:0,paid:0}
}
function plan(){
  const fingerprint=hash(['control-policy.js','control-plan.cjs','control-run.cjs','control-meter.cjs','fork-run.cjs','same-world.cjs'].map(read).join('\n'))
  const seen=new Set()
  const rows=cases().flatMap(({tag,slot,tick,digest,seed,rotation,seat},j)=>arms.map((_,i)=>{
    const arm=arms[(i+j)%arms.length],key=[tag,slot,arm].join('-')
    assert(!seen.has(key));seen.add(key)
    return {tag,slot,tick,digest,seed,rotation,seat,arm,key,horizon,fingerprint}
  }))
  assert(rows.length>0)
  return rows
}
function tasks(){
  const rows=plan()
  require('./pool.cjs').saveOnce('control-lock.json',rows)
  return rows.map(({tag,slot,arm,key})=>({key:'control-'+key,script:'control-run.cjs',args:[tag,slot,arm,horizon],done:output(key)}))
}
if(require.main===module)require('./fork-queue.cjs').queue(tasks(),+process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
module.exports={patch,init,plan,arms,tasks,output,horizon}

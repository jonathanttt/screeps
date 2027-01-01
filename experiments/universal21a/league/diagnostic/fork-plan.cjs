'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {base,hash,jobs}=require('./fork-collect.cjs')
const arms=['Base','Repeat','Wait','Fit'],horizon=1500
const policy=()=>fs.readFileSync(require.resolve('./fork-policy.js'),'utf8').replaceAll('\r\n','\n')
function patch(original,mode){
  assert(arms.includes(mode))
  const modules={...original,forkPolicy:policy()}
  for(const k of ['u18remote','he_u18remote']){
    const marker=' const {body,room,role,line,charge,reason,gain}=next'
    assert.equal(modules[k].split(marker).length,2)
    modules[k]=modules[k].replace(marker,`
 if(next.reason==='advance'&&Game.time<=Memory.forkUntil){
   const room=sp.room,decision=Memory.v13eStatus.decision
   const order={line:next.line,cost:next.charge,bank:room.energyAvailable,gain:next.gain,
     protected:!!(j.hold||j.floor||j.coverBid||['m','c'].includes(j.due)||!ready||
       ['emergency','rebuild','recover'].includes(decision.mode))}
   const sample=s.forkTest=order
   const choice=require('forkPolicy')(Memory.forkMode,Memory.forkSample,order,Game.time)
   if(choice?.reserve){
     // Do not let j.hold bypass the old payback check on a funded order.
     j.hold=true
     j.reserve=Math.max(j.reserve||0,choice.reserve)
     sample.action='Wait'
   }else if(choice?.pairs){
     const n=choice.pairs
     next.body=[...Array(n).fill(CARRY),...Array(n).fill(MOVE)]
     next.charge=choice.cost
     next.gain=choice.gain
     sample.action='Fit'
   }
 }
`+marker)
  }
  return modules
}
function cases(){
  return jobs.flatMap((_,i)=>JSON.parse(fs.readFileSync(path.join(base,'source'+i,'done.json'))))
}
function output(key){return path.join(base,key+'.result.json')}
function plan(){
  const table=cases()
  assert(table.length>0)
  const fingerprint=hash(policy()+patch.toString().replaceAll('\r\n','\n')+fs.readFileSync(require.resolve('./fork-run.cjs'),'utf8').replaceAll('\r\n','\n'))
  const rows=table.flatMap((m,j)=>Array.from({length:4},(_,i)=>{
    const arm=arms[(i+j)%4]
    return {tag:m.tag,slot:m.slot,digest:m.digest,tick:m.tick,seed:m.seed,rotation:m.rotation,seat:m.seat,attempt:m.attempt,price:m.bid.cost,balance:m.bid.bank,
      arm,horizon,fingerprint,key:[m.tag,m.slot,arm].join('-')}
  }))
  return rows
}
function tasks(){
  const rows=plan()
  require('./pool.cjs').saveOnce('fork-lock.json',rows)
  return rows.map(({key,tag,slot,arm,horizon})=>({key,script:'fork-run.cjs',args:[tag,slot,arm,horizon],done:output(key)}))
}
module.exports={plan,patch,tasks,cases,arms,output,horizon}

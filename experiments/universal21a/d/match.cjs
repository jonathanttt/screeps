'use strict'
const base=require('../c/match.cjs')
function match(seed,rotation,variant){
  if(!['C','D','G','Q'].includes(variant))throw Error('Expected C, D, G or Q')
  const r=base.match(seed,rotation,'N')
  if(variant!=='C'){
    const k=r.candidate
    if(variant==='Q'){
      // Same economy and crews as C. Leave all qualification, recall and
      // safety decisions alone. Gate only voluntary score-driven redirects.
      const test='alternative.score>active.score+toll'
      const code=r.modules[k].u18remote
      if(code.split(test).length!==2)throw Error('C redirect hook drift')
      r.modules[k].u18remote=code.replace(test,'(alternative.pressure>0||active.pressure>0)&&'+test)
    }else r.modules[k]=require(variant==='D'?'./policy.cjs':'./gate.cjs').install(r.modules[k])
    r.players[k].hash=require('node:crypto').createHash('sha256').update(JSON.stringify(r.modules[k])).digest('hex')
  }
  return r
}
module.exports={...base,match}

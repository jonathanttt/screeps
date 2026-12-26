'use strict'
const assert=require('node:assert/strict')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function match(seed,i,name){
 const [candidate,pressureCase]=name.split('_')
 assert(['K','Kplus','Press','Block','Lean','Scout'].includes(candidate))
 assert(['none','standard','strong'].includes(pressureCase))
 const mod={K:'./match.cjs',Kplus:'./challenger.cjs',Press:'./press.cjs',Block:'./block.cjs',Scout:'./scout.cjs',Lean:'./lean.cjs'}[candidate]
 const r=require(mod).match(seed,i,candidate)
 const x=r.players.findIndex(p=>p.version==='V18.C')
 if(pressureCase==='none'){
   const vanilla=require('../h/match.cjs').match(seed,i,'H2')
   r.modules[x]=vanilla.modules[x]
   r.pressure=false
 }else if(pressureCase==='strong'){
   const code=r.modules[x].main
   const rule='Math.floor((now-4000)/1600)'
   assert.equal(code.split(rule).length,2)
   r.modules[x].main=code.replace(rule,'Math.floor((now-4000)/800)')
 }
 r.players[x].hash=hash(r.modules[x])
 return r
}
module.exports={match}

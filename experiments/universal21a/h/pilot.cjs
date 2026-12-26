'use strict'
// Additional one-seed diagnostic, excluded from H0-H8 and the policy search.
// Replace only the secondary work-order gate. Keep the first car, queue,
// energy checks, ROI and home scheduling identical to H0.
const assert=require('node:assert/strict')
const base=require('../f/match.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function match(seed,i,v){
 assert.deepEqual([seed,i,v],[673934,2,'J'])
 const r=base.match(seed,i,'F'),m=r.modules[r.candidate]
 const gate="healthy('m')>=3&&healthy('c')>=2"
 assert.equal(m.u18remote.split(gate).length,2)
 m.u18remote=m.u18remote.replace(gate,"(healthy('m')>=3||healthy('workGate')>=10)&&healthy('c')>=2")
 const h="const healthy = (r) => locals.filter"
 assert.equal(m.u18remote.split(h).length,2)
 m.u18remote=m.u18remote.replace(h,
   "const healthy = (r) => r==='workGate'?locals.reduce((n,c)=>n+(c.memory.role==='m'&&c.ticksToLive>145?c.getActiveBodyparts(WORK):0),0):locals.filter")
 r.players[r.candidate].hash=hash(m)
 r.remoteHash=hash(base.locked.map(key=>m[key]))
 return r
}
module.exports={match}

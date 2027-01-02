'use strict'
// Two independent changes to the P investment chain. Keep all Shift decisions.
const assert=require('node:assert/strict')
function patch(old,mode){
 assert(['Dispatch','Credit','Joint','Window'].includes(mode))
 const m={...old}
 function edit(k,a,b){
   assert.equal(m[k].split(a).length,2,k)
   m[k]=m[k].replace(a,()=>b)
   new Function('module','require',m[k])
 }
 if(mode!=='Credit'&&mode!=='Window'){
   for(const k of ['he_u18remote','u18remote']){
     const key=' if(next.charter)memory.charter=next.charter'
     edit(k,key,key+"\n if(next.bundle&&role==='rc')memory.dispatch=now+body.length*3+75")
   }
   const mark="    const old = lanes.get(m.line), car = m.role === 'rc'"
   edit('lanes',mark,mark+`
    // Keep a new package vehicle on its funded line on the outbound trip.
    // Closed routes, military recalls and loaded returns are never blocked.
    if(car&&m.dispatch>Game.time&&old?.open&&old.miner&&!old.l.info.threat&&
       !m.returning&&!m.withdrawn)continue`)
 }
 if(mode!=='Dispatch'){
   // An existing reservation already pays the live baseline rate.
   // A future claim, or paid travel before activation, is not proven yet.
   const a='cargo:d.capacity,pairs,quality:'
   for(const k of ['he_u18remote','u18remote'])edit(k,a,mode==='Window'?'cargo:d.capacity,held:!!window&&!!info.reserved,pairs,quality:':'cargo:d.capacity,held:!!info.reserved,pairs,quality:')
   edit('pPackage','support,credit,slots})','support,credit,slots,held})')
   edit('pPackage','base=Math.min(5,2*work,cargo/cycle)','base=Math.min(held?10:5,2*work,cargo/cycle)')
   edit('pPackage','nextRate-Math.min(5,work*2,cargo/cadence)','nextRate-Math.min(held?10:5,work*2,cargo/cadence)')
 }
 return m
}
module.exports={patch}

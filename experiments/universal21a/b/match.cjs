'use strict'
const hash=m=>require('node:crypto').createHash('sha256').update(JSON.stringify(m)).digest('hex')
function match(seed,rotation,variant){
 const pressure='EGH'.includes(variant)
 const {world,players,modules}=require('./seats.cjs').prepare(seed,rotation,'GI'.includes(variant)?'C':variant==='H'?'E':variant)
 const candidate=players.findIndex(p=>p.version==='V21.A')
 players[candidate].variant=variant
 for(const p of players)Object.assign(p.stats,{watch:0,retreat:0,hard:0,hitsTaken:0})
 if(pressure)require('./pressure.cjs').install(world,players,modules)
 if(variant==='I'){
   modules[candidate]=require('./dual.cjs').install(modules[candidate])
   players[candidate].hash=hash(modules[candidate])
 }
 if(variant==='H'){
   modules[candidate]=require('./escape.cjs').install(modules[candidate])
   players[candidate].hash=hash(modules[candidate])
 }
 return {world,players,modules,candidate,pressure}
}
module.exports={match}

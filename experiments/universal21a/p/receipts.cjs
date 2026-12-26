'use strict'
// Independent, per-match ledger. Read engine objects/events, not ROI estimates.
// All builders in this arena are unboosted. Count the final build event on a
// tile, including a later rebuild, regardless of who originally placed it.
function createReceipts(){
 const seen=new Set()
 const totals={reservers:0,reserveActions:0,bigMiners:0,trucks:0,extraTrucks:0,roads:0,roadEnergy:0,homeRoads:0,homeRoadEnergy:0,escorts:0,escortCost:0}
 function step({all,candidate,owner,mem,result,logs,C}){
  const home=result.players[candidate].room
  const memory=mem[candidate].creeps||{}
  for(const c of all){
   if(c.type!=='creep'||owner(c)!==candidate||seen.has(c._id))continue
   seen.add(c._id)
   if(!c.spawning)continue
   const m=memory[c.name]
   if(m?.v21i==='escort'){
    totals.escorts++
    totals.escortCost+=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
   }
   if(!m?.remote||!m.v13e)continue
   if(m.role==='rv')totals.reservers++
   if(m.role==='rm'&&c.body.filter(b=>b.type===C.WORK).length>=5)totals.bigMiners++
   if(m.role==='rc'){
    totals.trucks++
    if(m.line&&all.some(t=>{
     if(t===c||t.type!=='creep'||owner(t)!==candidate)return false
     const a=memory[t.name]
     return a?.remote&&a.role==='rc'&&a.line===m.line&&a.target===m.target
    }))totals.extraTrucks++
   }
  }
  for(const [index,raw] of logs.entries()){
   if(!raw||raw==='[]')continue
   for(const {objectId,event,data} of Array.isArray(raw)?raw:JSON.parse(raw)){
    if(!seen.has(objectId))continue
    if(event===C.EVENT_RESERVE_CONTROLLER)totals.reserveActions++
    if(event===C.EVENT_BUILD&&data.structureType===C.STRUCTURE_ROAD){
     totals[index===home?'homeRoadEnergy':'roadEnergy']+=data.amount
     if(data.incomplete===false)totals[index===home?'homeRoads':'roads']++
    }
   }
  }
  return totals
 }
 return {step}
}
module.exports={createReceipts}

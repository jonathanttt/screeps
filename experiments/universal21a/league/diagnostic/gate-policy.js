'use strict'
// Record overlapping conditions without changing Return's original guard order.
function inspect(c,sp,obstacle,recall,unsafe,near){
  const {x,y,roomName}=c.pos,edge=!x||!y||x===49||y===49
  const home=sp.room.name===roomName
  const cargo=c.store[RESOURCE_ENERGY]
  const watch=edge&&cargo
  const s=Memory.gateProbe||={inside:{},outside:{}}
  const row=home?s.inside:s.outside
  const hit=k=>{if(watch)row[k]=(row[k]||0)+1}
  hit('loaded')
  if(c.fatigue)hit('fatigue')
  if(!c.memory.returning)hit('notReturning')
  if(unsafe)hit('unsafeExit')
  if(near)hit('close')
  if(recall)hit('recall')
  if(watch&&home&&c.room.find(FIND_HOSTILE_CREEPS).some(e=>e.getActiveBodyparts(ATTACK)||e.getActiveBodyparts(RANGED_ATTACK)))hit('armedRoom')
  if(recall||unsafe||near)return false
  hit('allowed')
  const gate=c.memory.gateHistory||={}
  if(!require('return').retry(gate,Game.time,sp.room.name,roomName,edge,cargo))return false
  hit('retry')
  if(!require('landing')(c,sp,obstacle))return false
  hit('step')
  return true
}
module.exports=inspect

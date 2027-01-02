'use strict'
// Ordinary entries keep their existing route. Change only a second fast
// arrival while still carrying cargo after an outward bounce.
function retry(history,now,home,room,edge,cargo){
  if(!edge||!cargo){
    delete history.arrival
    delete history.bounced
    return false
  }
  if(room!==home){
    if(history.arrival===now-1)history.bounced=now
    return false
  }
  history.arrival=now
  return history.bounced!==undefined&&now-history.bounced<=2
}
function land(c,sp,obstacle){
  const {x,y}=c.pos
  const edge=!x||!y||x===49||y===49
  const back=retry(c.memory.gateHistory||={},Game.time,sp.room.name,c.room.name,edge,c.store[RESOURCE_ENERGY])
  if(!back)return false
  return require('landing')(c,sp,obstacle)
}
module.exports={land,retry}

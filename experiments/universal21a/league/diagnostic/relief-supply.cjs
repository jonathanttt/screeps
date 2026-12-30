'use strict'
const assert=require('node:assert/strict')
// F already calls supply.plan below 650. Only change the E phase.
// The protected truck is part of the regular fleet, never an extra spawn.
function reserve(sp,workers,trucks,seats,bays,stores,flows){
  const ctrl=sp.room.controller
  if(!Memory.relief?.first||ctrl.level<3||sp.room.energyCapacityAvailable>=650||
     trucks.length<3||flows.some(d=>!d.team.some(c=>c.ticksToLive>50)))return
  if(sp.room.find(FIND_HOSTILE_CREEPS).some(c=>c.getActiveBodyparts(ATTACK)||c.getActiveBodyparts(RANGED_ATTACK)))return
  const E=RESOURCE_ENERGY
  const patient=workers.find(c=>c.pos.inRangeTo(ctrl,3)&&c.store[E]<=10)
  const i=patient&&seats[patient.memory.slot]?.bay
  if(i==null||(stores[i]?.amount||0)>10)return
  const pick=trucks.filter(c=>c.memory.out&&!c.memory.refill&&c.store[E]&&c.ticksToLive>50&&
     c.room.name===sp.room.name&&c.getActiveBodyparts(MOVE)&&!(c.memory.yieldUntil>Game.time))
    .sort((a,b)=>a.pos.getRangeTo(bays[i])-b.pos.getRangeTo(bays[i])||a.name.localeCompare(b.name))[0]
  if(pick){
    pick.memory.dock=i
    Memory.relief.assigned=(Memory.relief.assigned||0)+1
    return pick
  }
}
function apply(modules,version){
  assert(['Supply','Reserve'].includes(version))
  const marker='!war?.restart && scaled && Memory.v13eSupplyOff !== true &&'
  const normal='supply.plan({ sp, workers, trucks, seats, bays, stores, need, flows })'
  const before=marker+'\n      '+normal
  assert.equal(modules.he_u18adaptive.split(before).length,2)
  const fall=version==='Reserve'?" || require('resupply')(sp,workers,trucks,seats,bays,stores,flows)":''
  if(fall)modules.resupply='module.exports='+reserve.toString()
  modules.he_u18adaptive=modules.he_u18adaptive.replace(before,
    marker.replace('scaled','(scaled || (controller.level>=3 && Memory.relief?.first))')+'\n      ('+normal+fall+')')
}
module.exports={apply,reserve}

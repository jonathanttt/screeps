'use strict'
// Use one loaded vehicle only after the ordinary forecast declines the trip.
// No credit for arriving at the dock. The external harness counts transfers.
function reserve(sp,workers,trucks,seats,bays,stores,flows,war){
  const room=sp.room,ctrl=room.controller,now=Game.time
  const audit=Memory.lifeline||={calls:0,shortage:0,assigned:0,low:0}
  if(ctrl.level<3||war?.pause||war?.restart||war?.blockRemote)return
  if(trucks.length<3||!flows.length||flows.some(d=>!d.team.some(m=>m.ticksToLive>50)))return
  audit.calls++
  const E=RESOURCE_ENERGY
  const patients=workers.filter(u=>u.pos.inRangeTo(ctrl,3)&&u.store[E]<=10&&
    u.getActiveBodyparts(WORK)>0&&seats[u.memory.slot]&&(stores[seats[u.memory.slot].bay]?.amount||0)<=10)
  if(!patients.length)return
  audit.shortage++
  if(room.find(FIND_HOSTILE_CREEPS).some(c=>c.getActiveBodyparts(ATTACK)||c.getActiveBodyparts(RANGED_ATTACK)))return
  // Continue the current trip first, unless its dock has already been fed.
  const loads=trucks.filter(c=>c.memory.out&&!c.memory.refill&&c.store[E]&&c.ticksToLive>50&&
    c.room.name===room.name&&c.getActiveBodyparts(MOVE)&&!(c.memory.yieldUntil>now))
  if(!loads.length)return
  const same=loads.find(c=>c.id===audit.vehicle&&audit.at===now-1)
  const patient=same&&patients.find(u=>seats[u.memory.slot].bay===audit.dock)
  const i=patient?audit.dock:seats[patients[0].memory.slot].bay
  const pick=patient?same:loads.sort((a,b)=>a.pos.getRangeTo(bays[i])-b.pos.getRangeTo(bays[i])||a.name.localeCompare(b.name))[0]
  pick.memory.dock=i
  audit.first??=now
  audit.at=now
  audit.dock=i
  audit.vehicle=pick.id
  audit.assigned++
  if(room.energyCapacityAvailable<650)audit.low++
  return pick
}
module.exports=reserve

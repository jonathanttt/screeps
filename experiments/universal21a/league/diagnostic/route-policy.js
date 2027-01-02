'use strict'
// A full lap can run mine -> spawn -> controller. Avoid sending a loaded
// truck back across the room after it has reached the controller district.
// Exempt any existing delivery reservation or emergency order.
module.exports=function keep(tr,sp,base,ctrl,trucks,war){
  const m=tr.memory
  if(m.dock==null||m.refill||m.saveUntil>=Game.time||m.fromStorage||
    !tr.pos.inRangeTo(ctrl,16)||tr.pos.inRangeTo(base,10))return false
  const s=Memory.v13eStatus,j=Memory.v21i?.j
  if(sp.room.controller.level<3||!j||j.floor||j.due||j.hold||j.coverBid||
    war?.pause||war?.restart||s?.defense?.deficit||s?.risk?.power||
    !['economy','reserve','expand'].includes(s?.decision?.mode))return false
  if(sp.room.energyAvailable<100)return false
  const other=trucks.some(c=>c!==tr&&c.room===sp.room&&c.memory.out&&c.store[RESOURCE_ENERGY]>0&&
    c.pos.inRangeTo(base,10)&&!c.memory.fromStorage)
  if(!other)return false
  const a=Memory.routePass||={declines:0}
  a.declines++
  return true
}

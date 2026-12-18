'use strict'
// A bay serves several upgrader seats. Compare remaining WORK ticks, not
// stored energy: 150 energy lasts 6 ticks at 25 WORK but 30 ticks at 5 WORK.
const E = RESOURCE_ENERGY
function distance(a,b) {
  return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
}
function plan({workers,trucks,bays,seats,stores,controller}) {
  const stats=Memory.starvation || (Memory.starvation={
    stationTicks:0, dryTicks:0, priorityTrips:0, drops:0
  })
  const docks=bays.map((pos,i)=>({
    pos,i,stock:stores[i]?.amount||0,work:0,incoming:[]
  }))
  for(const u of workers) {
    const atWork=u.pos.inRangeTo(controller,3)
    if(atWork) {
      stats.stationTicks++
      if(!u.store[E])stats.dryTicks++
    }
    const seat=seats[u.memory.slot]
    if(!seat)continue
    const d=docks[seat.bay]
    d.work+=u.getActiveBodyparts(WORK)
    if(atWork)d.stock+=u.store[E]
  }
  const active=docks.filter(d=>d.work>0)
  const enabled=controller.level>=3
  const eta=(t,d)=>distance(t.pos,d.pos)+Math.ceil((t.fatigue||0)/2)
  // When a prior shipment is still on the way, include it before assigning
  // any new trucks. Rebuild from live cargo every tick so lost trucks vanish.
  const pending=new Map()
  function reserve(t,d) {
    const item={eta:eta(t,d),energy:t.store[E]}
    pending.set(t,item)
    d.incoming.push(item)
  }
  if(enabled)for(const t of trucks) {
    const d=docks[t.memory.dock]
    if(d?.work && t.memory.out && t.store[E] && t.room.name===controller.room.name &&
       !t.memory.refill)reserve(t,d)
  }
  function remaining(d,arrival,ignore) {
    let stock=d.stock
    // A truck due substantially later cannot prevent this outage.
    for(const item of d.incoming)
      if(item!==ignore && item.eta<=arrival+4)stock+=item.energy
    return stock/d.work
  }
  function urgent(t,sp) {
    const d=docks[t.memory.dock]
    if(!enabled || !d?.work || !t.store[E] || t.memory.refill || t.pos.inRangeTo(sp,3))return false
    const travel=eta(t,d)
    // Avoid pulling trucks back across the room just as they approach an
    // undersupplied bay. Fresh cargo is still available to the Spawn first.
    if(travel>7 || remaining(d,travel,pending.get(t))>travel+4)return false
    stats.priorityTrips++
    return true
  }
  function assign(t) {
    if(!active.length)return undefined
    const keep=docks[t.memory.dock]
    if(keep?.work) {
      if(!pending.has(t))reserve(t,keep)
      return keep.i
    }
    let best,score=Infinity
    for(const d of active) {
      const travel=eta(t,d)
      const buffer=remaining(d,travel)-travel
      // Prioritize predicted stockouts; use travel time to break ties so a
      // farther bay isn't rewarded for being farther away when both are dry.
      const cost=Math.max(0,buffer)+travel*0.4
      if(cost<score) {score=cost; best=d}
    }
    reserve(t,best)
    return best.i
  }
  function divert(t) {
    const item=pending.get(t)
    if(item)item.energy=0
  }
  function unload(t,dock) {
    if(!enabled || !t.store[E] || !t.pos.isEqualTo(dock))return false
    if(t.drop(E)!==OK)return false
    stats.drops++
    return true
  }
  return {enabled,assign,urgent,unload,divert}
}
module.exports={plan}

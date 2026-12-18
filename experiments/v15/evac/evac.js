'use strict'
// An external warning is the only scheduled input. No match times, map seeds
// or enemy Memory are available here. After the all-clear, require fresh vision.
function begin(sp) {
  const alert=Boolean(Game.flags && Game.flags.OffsiteAlert)
  const prior=Memory.alert15
  Memory.alert15=alert
  if(!alert&&!prior)return
  if(!alert){
    Memory.evac15.cleared=Game.time
    return
  }
  const away=Object.values(Game.creeps).filter(c=>!c.spawning && c.room.name!==sp.room.name).length
  if(!prior)Memory.evac15={raised:Game.time,recalls:away,reused:0,replaced:0}
  const state=Memory.evac15
  state.away=away
  if(away)state.lastAway=Game.time
  // First observation without anyone outside. This alone cannot distinguish a
  // successful return from a death. Replay positions and reuse are separate.
  else if(state.safe==null)state.safe=Game.time
}
function closed() {
  const state=Memory.evac15
  return Memory.alert15 || Boolean(state && state.cleared && !state.observed)
}
function guard(intel) {
  const state=Memory.evac15
  if(state && state.cleared && !state.observed && intel && intel.seen>=state.cleared)
    state.observed=Game.time
  return intel && closed()?{...intel,blocked:true}:intel
}
function record(mask) {
  const state=Memory.evac15
  if(mask && state && state.observed && !state.reopened)state.reopened=Game.time
}

// Called only in the home room for a closed remote line. A loaded creep keeps
// its original identity for the return journey, including the final unload.
function homeDuty(c,sp,home,crew,go) {
  const m=c.memory,E=RESOURCE_ENERGY
  if(!Memory.alert15)return false
  const storage=sp.room.storage
  if(c.store[E]){
    const to=sp.store.getFreeCapacity(E)>0?sp:
      storage&&storage.store.getFreeCapacity(E)>0?storage:null
    if(to && c.ticksToLive>2) {
      if(c.pos.isNearTo(to))c.transfer(to,E)
      else go(c,to.pos,1)
      return true
    }
    // With no free storage, V14 dispatch can still deliver a truck's cargo
    // to the upgraders. The normal miner fallback waits off the lanes.
    return false
  }
  if(m.role==='c'){
    // It is now safe for the home dispatcher to allocate this empty truck.
    // Clear the remote leg's tracking before carrying any home production.
    for(const key of ['roiCargo','tripStart','tripLine','relayed14','dock','refill','refillEnd'])delete m[key]
    m.out=true
    m.field=home[m.slot%2].i
    Memory.evac15.reused++
    return true
  }
  if(m.role==='m'&&c.ticksToLive>100&&c.getActiveBodyparts(WORK)>=4) {
    // Only fill a genuinely open post. Do not evict the local miner or
    // double-book the same slot when several miners arrive together.
    const free=home.find(f=>!crew.some(other=>other.memory.role==='m'&&other.memory.field===f.i))
    if(free){
      m.field=free.i
      m.slot=0
      m.key='m'+free.i+'-0'
      Memory.evac15.replaced++
      return true
    }
  }
  return false
}
module.exports={begin,closed,guard,record,homeDuty}

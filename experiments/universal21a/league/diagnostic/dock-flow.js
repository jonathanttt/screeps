'use strict'
// Value a dock in ticks of work, not raw energy. A worker on the way to
// its seat does not consume energy at that dock yet.
function select(demand,amount,eta,prior,protectedTrip,load){
  const live=demand.map((_,i)=>i).filter(i=>demand[i]>0)
  if(!live.length)return prior
  if(live.includes(prior)&&(protectedTrip||eta[prior]<=2))return prior
  const score=i=>(amount[i]+load/2)/demand[i]+eta[i]*.65
  const best=live.reduce((v,i)=>score(i)<score(v)?i:v)
  if(live.includes(prior)&&score(prior)<=score(best)+12)return prior
  return best
}
function map(workers,bays,seats,stores,controller){
  const demand=bays.map(()=>0)
  const amount=stores.map(p=>p?.amount||0)
  for(const u of workers){
    const i=seats[u.memory.slot]?.bay
    if(i==null||!u.pos.isNearTo(bays[i])||!u.pos.inRangeTo(controller,3))continue
    demand[i]+=u.getActiveBodyparts(WORK)
    amount[i]+=u.store[RESOURCE_ENERGY]
  }
  return function route(tr,prev,protectedTrip,cargo){
    const eta=bays.map(b=>tr.pos.getRangeTo(b))
    const dest=select(demand,amount,eta,prev,protectedTrip,cargo)
    amount[dest]+=cargo
    const s=Memory.dockFlow||={changed:0,orphan:0}
    if(dest!==prev){
      s.changed++
      if(!demand[prev])s.orphan++
    }
    return dest
  }
}
module.exports={map,select}

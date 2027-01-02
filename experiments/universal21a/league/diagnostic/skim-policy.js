'use strict'
// Only use trucks already returning empty or partially loaded to this
// source. Do not touch the first truck, the storage draw or the route.
// Aim for one full load. Remember the request, not a fictitious receipt.
module.exports=function skim(local,active,piles,field,reserved,enable){
  if(!local.length)return
  const e=RESOURCE_ENERGY
  const counters=Memory.skim||={opportunities:0,ordered:0,receipts:0,orderedEnergy:0,actual:0}
  const used=new Set([reserved?.id])
  for(const c of local){
    if(c===active||c.memory.out||c.memory.role!=='c'||c.memory.field!==field.i)continue
    const free=c.store.getFreeCapacity(e)
    if(!free||!c.pos.inRangeTo(field.pos,2))continue
    const pile=piles.filter(p=>p.resourceType===e&&!used.has(p.id)&&p.amount>=free&&
      p.pos.isNearTo(field.pos)&&c.pos.isNearTo(p)).sort((a,b)=>a.amount-b.amount)[0]
    if(!pile)continue
    used.add(pile.id)
    counters.opportunities++
    if(!enable||c.pickup(pile)!==OK)continue
    counters.ordered++
    counters.orderedEnergy+=free
    c.memory.skim={tick:Game.time,before:c.store[e]}
  }
}
module.exports.settle=(trucks)=>{
  for(const c of trucks){
    const p=c.memory.skim
    if(!p)continue
    if(p.tick===Game.time-1&&c.store[RESOURCE_ENERGY]>p.before){
      Memory.skim.actual+=c.store[RESOURCE_ENERGY]-p.before
      Memory.skim.receipts++
    }
    delete c.memory.skim
  }
}

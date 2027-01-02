'use strict'
// Break even over three miner lifetimes. Pay one room-wide CLAIM bill
// per 600 ticks. Price only a source that delivered its own first loads.
function investment(rooms,book,now,cap,level,remaining,unitCost){
  if(level<2||cap>=650||!rooms||!book)return null
  let surplus=0,lines=0
  for(const i of Object.values(rooms)){
    if(!i.ctrl||i.blocked||i.foreign||i.issue||i.until>now||i.brake>now||now-i.seen>170)continue
    let extra=0,active=0
    for(const x of [i.source,i.spare]){
      if(!x)continue
      const receipt=book[x.id]
      const cycle=Math.max(x.steps+x.cost+12,i.cycles?.[x.id]||0)
      if(!receipt||receipt.total<900||now-receipt.last>Math.max(350,cycle*3)||cycle>135)continue
      const newCars=Math.ceil(cycle*10/300)-Math.ceil(cycle*5/300)
      const duration=Math.max(0,4500-8*(i.ctrl.cost+6)-3*(2*x.cost+24)-cycle)
      const quality=i.threat ? .45 : i.strikes ? .62 : .80
      const profit=duration*5*quality-3*(200+600*newCars)
      if(profit>0){extra+=profit;active++}
    }
    const net=extra-8*650
    if(net>0){surplus+=net;lines+=active}
  }
  if(!lines)return null
  const construction=remaining+Math.max(0,Math.ceil((650-cap)/50)-1)*unitCost
  return {lines,construction,net:Math.floor(surplus-construction)}
}
function release(c,target,sp,state){
  const j=Memory.v21i?.j,status=Memory.v13eStatus,r=sp.room,cap=r.energyCapacityAvailable
  if(cap>=650||state.hold||j?.floor||j?.due||j?.coverBid||j?.hold||status.defense?.threats||
    ['rebuild','emergency','recover'].includes(status.decision?.mode)||c.store.energy)return false
  const out=Memory.v13e.outposts
  const plan=investment(out?.rooms,out?.harbor,Game.time,cap,r.controller.level,
    target.progressTotal-target.progress,CONSTRUCTION_COST[STRUCTURE_EXTENSION])
  if(!plan||plan.net<=0)return false
  const a=Memory.foundry||={first:Game.time,go:0,offers:0}
  a.offers++
  a.plan=plan
  const need=Math.min(sp.store.energy,c.store.getFreeCapacity(RESOURCE_ENERGY))
  if(c.pos.isNearTo(sp)&&r.energyAvailable<Math.max(j?.reserve||0,150)+need)return false
  if(r.energyAvailable<cap)a.go++
  return true
}
module.exports={investment,release}

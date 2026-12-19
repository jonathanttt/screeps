'use strict'
// The plan loader supplies the same parameters for both seats.
const params=/*experiment*/{}
const clamp=(lo,hi,n)=>Math.max(lo,Math.min(hi,n))
function goal(row,f,quantity){
  // Baseline travel capacity plus route allowance. Adjust at most one heavy
  // truck when a sustained pile builds up or when waiting dominates.
  const base=clamp(6,36,Math.ceil((2*f.delivery+6)/5))
  if(row.samples>=100){
    const mean=row.stock/row.samples
    if(row.queue>row.samples*.35)row.extra=Math.max(-4,row.extra-2)
    else if(mean>450)row.extra=Math.min(6,row.extra+2)
    else if(mean<100)row.extra-=Math.sign(row.extra)
    row.samples=row.stock=row.queue=0
  }
  const carry=clamp(6,36,base+params.local+row.extra)
  const priority=clamp(0,.32,quantity/3000)
  return {carry,priority}
}
function prepare(home,crew,sp){
  const stats=Memory.eco16||(Memory.eco16={})
  const piles=sp.room.find(FIND_DROPPED_RESOURCES).filter(p=>p.resourceType===RESOURCE_ENERGY)
  for(const f of home){
    const row=stats[f.i]||(stats[f.i]={samples:0,stock:0,queue:0,extra:0})
    const q=piles.reduce((sum,p)=>sum+(p.pos.isNearTo(f.pos)?p.amount:0),0)
    const waiting=crew.filter(c=>c.memory.role==='c'&&c.memory.field===f.i&&!c.spawning&&
      !c.memory.out&&c.room.name===sp.room.name&&c.pos.inRangeTo(f.bay,2)).length
    row.samples++
    row.stock+=q
    if(waiting>=2)row.queue++
    const {carry,priority}=goal(row,f,q)
    f.epoch16=Game.time
    f.priority16=priority
    f.carry16=carry
  }
}
// Never lose the last truck. Once viable, replace expiring WORK before
// funding additional vehicles that only partially fill a transport gap.
function vehicleFirst(deficits,work){
  return work>=params.floor||deficits.some(d=>d.ratio<.48)
}
function budget(reserved,mask){
  if(!mask)return 15
  return reserved?params.work:params.work-10
}
module.exports={params,prepare,goal,vehicleFirst,budget}

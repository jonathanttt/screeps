'use strict'
// Additional offer only. Existing emergency, portfolio and room-level
// stop-loss checks retain control of the Spawn.
function quote(d,src,cars,pending,rate,quality,cap,ready,info,now){
  if(!ready||cap<650||d.cycle>250||d.work<2||!rate||info.brake>now||
     info.foreign||info.until||info.back<1500||info.back<=info.paid)return
  const max=Math.min(7,Math.floor(cap/100))
  // Reserve one extra spawn slot for a cohort due to retire together.
  const lead=Math.ceil(d.cycle/2)+max*6+12
  const near=cars.filter(c=>c.memory.role==='rc'&&!c.memory.withdrawn)
  const overlap=near.filter(c=>c.ticksToLive<=lead+max*6).length>=2
  const horizon=lead+(overlap?max*6:0)
  const retiring=near.filter(c=>c.ticksToLive<=horizon)
  if(!retiring.length)return
  const left=cars.filter(c=>c.memory.role==='rc'&&c.ticksToLive>horizon)
  const incoming=pending.filter(c=>c.memory.role==='rc')
  if(left.length+incoming.length>=6)return
  const capacity=[...left,...incoming].reduce((sum,c)=>sum+c.store.getCapacity(RESOURCE_ENERGY),0)
  const yieldRate=Math.min(d.work*2,rate>5&&info.reserved>horizon+d.cycle?10:5)
  const unmet=yieldRate*d.cycle-capacity
  if(unmet<=0)return
  const pairs=Math.min(max,Math.max(3,Math.ceil(unmet/50)))
  const window=1200-d.cycle-src.cost-pairs*6-horizon
  const gain=Math.floor(Math.min(unmet,pairs*50)*Math.max(0,Math.floor(window/d.cycle))*quality)-pairs*100
  if(gain<=0)return
  return {pairs,gain,horizon,retiring:retiring.length,capacity}
}
module.exports=quote

'use strict'
// A rolling estimate of delivery pressure per source. Only bid on energy
// reachable from the bay. Persist into the next trip, never the entire match.
function observe(line,tick,pile,queue,stored){
  if(line.at===tick)return
  if(line.at!==tick-1)Object.assign(line,{ticks:0,loss:0,jam:0,excess:0,extra:0})
  line.at=tick
  line.ticks++
  line.loss+=Math.ceil(pile/ENERGY_DECAY)
  line.jam+=Number(queue>=2)
  line.excess+=Number(stored>=400)
  if(line.ticks<100)return
  // At most one six-part increase. Extra 300 capacity on a long line can
  // move ~3 energy/tick. A single queueing snapshot is not congestion.
  const stalled=line.jam>=30||line.excess>=45
  if(!stalled&&line.loss>=145)line.extra=6
  else if(stalled||line.loss<60)line.extra=0
  line.last=[tick,line.loss,line.jam,line.excess,line.extra]
  line.ticks=line.loss=line.jam=line.excess=0
}
function safe(status){
  const d=status.decision,w=status.wartime
  return d&&['expand','economy','reserve'].includes(d.mode)&&!d.metrics?.threats&&
    !w?.restart&&!w?.blockRemote&&!w?.pause&&!status.defense?.deficit
}
function scan(flows,piles,trucks){
  const status=Memory.v13eStatus
  if(!safe(status))return
  const s=Memory.conversion||={lines:{},boosts:0}
  for(const {f} of flows){
    const line=s.lines[f.i]||={}
    let pile=0,queue=0
    for(const p of piles)if(p.pos.isNearTo(f.pos)&&p.pos.isNearTo(f.bay))pile+=p.amount
    for(const t of trucks)if(t.memory.field===f.i&&!t.memory.out&&t.pos.inRangeTo(f.bay,2))queue++
    observe(line,Game.time,pile,queue,status.economy?.stock||0)
  }
}
function capacity(f,base){
  const s=Memory.conversion,l=s?.lines[f.i]
  if(!l||l.at!==Game.time||!l.extra)return base
  const floor=Math.ceil((f.delivery*2+10)/5)
  const target=Math.max(base,Math.min(36,floor+l.extra))
  if(target>base)s.boosts++
  return target
}
// The controller can be oversupplied even if past upgrade speed is low.
// Require sustained nearby stock, positive net income and no competing
// replacement order. Don't change the room's defensive or staffing floor.
function target(normal,work,cap,net,stock,rate,price,blocked){
  if(blocked||![normal,work,cap,net,stock,rate,price].every(Number.isFinite)||
    work<normal-1||stock<Math.max(200,work*16)||net<work+3||rate<work*.6)return normal
  const goal=Math.min(Math.floor(net-1),cap,work+4)
  // Past controller throughput is capped by the existing workforce. Discount
  // new WORK by the observed duty cycle; net income bounds the total.
  const duty=Math.min(1,rate/Math.max(1,work))
  const earn=Math.min(net-work-1,(goal-work)*duty)*1250
  return goal>=work+2&&earn>price*1.5?Math.max(normal,goal):normal
}
function demand(status,j,bid,work,room){
  const s=Memory.conversion||={offers:0}
  const d=status.decision,m=d.metrics,e=status.economy
  if(!safe(status)||bid.extra||!e||room.controller.level>=8||!j||j.floor||j.hold||
     j.coverBid||m.route||m.loss>=2||m.remoteNet<0||m.replace>room.energyCapacityAvailable*2)return
  const value=target(bid.target,work,d.workCap,m.net,e.stock,e.rate,room.energyCapacityAvailable,
    j.due==='m'||j.due==='c')
  if(value<=bid.target)return
  s.offers++
  s.last=[Game.time,bid.target,value,work,e.stock]
  bid.target=value
}
module.exports={observe,scan,capacity,demand,target}

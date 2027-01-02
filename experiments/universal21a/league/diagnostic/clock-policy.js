'use strict'
// One marginal remote purchase can consume both the cash and the last
// production slot before an upgrader expires. Protect only the minimum
// workforce that current net receipts can sustain. No permanent reserve.
function quote({cap,workCap,net,path,role,workers,cost,bodySize,source,advance}){
  if(!(cap>=400)||!(net>=8)||!(workCap>0)||!Number.isFinite(path)||path<0||
    !(cost>0)||!(bodySize>0)||advance||!['rc','rv','rm'].includes(role))return
  // Do not abandon the only worker or the only delivery vehicle of a line.
  if(role==='rm'&&!(source?.work>0))return
  if(role==='rc'&&!(source?.trucks>0))return
  const parts=cap>=650?5:cap>=550?4:3
  const price=100*parts+(cap>=100*parts+200?200:cap>=100*parts+150?150:100)
  const carry=price>=100*parts+150?2:1
  const move=price>=100*parts+200?2:1
  const build=(parts+carry+move)*3
  const travel=Math.ceil(path*parts/move)
  const wait=Math.max(3*bodySize,Math.ceil(cost/net))
  const lead=build+travel+wait
  const next=workers.reduce((n,w)=>n+(w.spawning||w.ttl>lead?w.work:0),0)
  // Avoid replacing a half-empty controller roster in a low-income room.
  const floor=Math.min(workCap,Math.floor(net)-2)
  if(next+1>=floor)return
  return {price,parts,next,floor,lead}
}
function protect(sp,crew,next,P,j){
  const s=Memory.v13eStatus,d=s.decision,m=d?.metrics
  if(!m||m.threats||s.defense?.deficit||s.wartime?.pause||s.wartime?.restart||
    !['expand','reserve','economy'].includes(d.mode)||sp.room.controller.level<3||
    sp.room.controller.level>=8||j.hold||j.floor||j.due||j.coverBid||j.work<8||
    next.restore||next.reason==='advance'||next.charter)return false
  const now=Game.time
  const budget=Memory.turnWindow
  if(budget&&now-budget.from>=35&&now-budget.from<100)return false
  const workers=crew.filter(c=>!c.memory.remote&&c.room.name===sp.room.name&&
    ['u','w'].includes(c.memory.role)).map(c=>({ttl:c.ticksToLive,spawning:c.spawning,work:c.getActiveBodyparts(WORK)}))
  const q=quote({cap:sp.room.energyCapacityAvailable,workCap:d.workCap,net:m.net,
    path:P.costs[4],workers,role:next.role,source:next.d,cost:next.charge,bodySize:next.body.length,advance:next.advance})
  if(!q)return false
  // Leave the actual home order to the existing miner, fleet, tower and
  // upgrader priority queue. No fictional debt if a different order wins.
  if(!budget||now-budget.from>=100)Memory.turnWindow={from:now}
  Memory.turnClock={tick:now,...q,skipped:next.role,charge:next.charge}
  require('leanBank').bid(q.price)
  return true
}
module.exports={quote,protect}

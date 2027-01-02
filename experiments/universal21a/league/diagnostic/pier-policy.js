'use strict'
// Deliver construction materials on the way to the controller. Keep an
// isolated worker on ordinary service if nobody reaches it within 85 ticks.
function eligible(sp,onSite=false){
 const s=Memory.v13eStatus,j=Memory.v21i?.j
 return s?.tick===Game.time&&s.wartime&&!s.wartime.pause&&!s.wartime.restart&&!s.wartime.blockRemote&&
   !Memory.v13e.infra?.hold&&sp.room.controller.level>=3&&(onSite||!j?.floor&&!j?.due)
}
function build(c,target,sp,walk){
 if(c.memory.role!=='b')return
 const now=Game.time,m=c.memory
 if(!target?.progressTotal||target.structureType!==STRUCTURE_TOWER||sp.pos.getRangeTo(target)<=5||
   c.ticksToLive<50||!eligible(sp,!!m.pier)){delete m.pier;return}
 const p=m.pier
 if(!p||p.id!==target.id)m.pier={id:target.id,last:now}
 const q=m.pier
 if(q.back){
   if(!c.store.energy)return
   q.back=false
 }
 if(c.store.energy)q.last=now
 if(now-q.last>85){q.back=true;return}
 q.at=now
 if(!c.pos.inRangeTo(target,3))walk(c,target.pos,3)
 else if(c.store.energy)c.build(target)
 return true
}
function address(c,tr,sp){
 const p=c.memory.pier
 if(!p||p.back||p.at<Game.time-1||p.paid===Game.time||c.spawning||c.room.name!==sp.room.name)return
 const target=Game.getObjectById(p.id)
 if(!target||!c.pos.inRangeTo(target,3)||c.store.energy>45)return
 const amount=Math.min(c.store.getFreeCapacity(RESOURCE_ENERGY),tr.store.energy)
 if(amount<50)return
 const d=tr.pos.getRangeTo(c),ctrl=sp.room.controller
 if(d>5||d+c.pos.getRangeTo(ctrl)>tr.pos.getRangeTo(ctrl)+4)return
 return {c,p,d,amount}
}
function serve(tr,sp,crew){
 if(!eligible(sp)||tr.store.energy<50||tr.ticksToLive<25||tr.room.name!==sp.room.name)return
 const chosen=crew.filter(c=>c.memory.role==='b').map(c=>address(c,tr,sp)).find(Boolean)
 if(!chosen)return
 const {c,p,d,amount}=chosen
 const s=Memory.pier||={first:Game.time,visits:0,sent:0,redirected:0}
 if(d<=1){
   if(tr.transfer(c,RESOURCE_ENERGY,amount)!==OK)return
   p.paid=Game.time
   s.sent+=amount
   s.visits++
   if(tr.memory.remote)tr.memory.arrived=tr.store.energy
   return true
 }
 // One detour at a time, never indefinitely follow a moving worker.
 if(p.truck!==tr.name){
   if(p.until>=Game.time||p.cool>=Game.time)return
   p.truck=tr.name
   p.until=Game.time+9
   p.cool=Game.time+16
 }
 if(Game.time>p.until){delete p.truck;return}
 if(tr.moveTo(c,{range:1,maxRooms:1,reusePath:2})!==OK)return
 s.redirected++
 return true
}
module.exports={build,serve}

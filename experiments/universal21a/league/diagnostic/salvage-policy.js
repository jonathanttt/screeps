'use strict'
// Dispatch one existing builder only after its regular supply path stalls.
// Keep a truck's worth of energy on the floor. No new bodies or spawn bid.
function choose(piles,from,to,source,capacity,life){
 let best=null,low=Infinity
 for(const p of piles){
   if(p.resourceType!=='energy'||p.amount<Math.max(600,capacity+350))continue
   if(!source.some(s=>p.pos.getRangeTo(s)<=2))continue
   const out=from.getRangeTo(p),back=to.getRangeTo(p)
   if(out>18||out+back>34||life<3*(out+back)+20)continue
   const cost=out*2+back-Math.min(5,p.amount/1000)
   if(cost<low){best=p;low=cost}
 }
 return best
}
function run(c,target,sp,state,enabled,walk){
 const m=c.memory,now=Game.time
 if(m.role!=='b')return false
 const clear=()=>{delete m.salvageTrip;delete m.salvageWait}
 if(!target?.progressTotal||target.structureType!==STRUCTURE_EXTENSION||c.store.energy||
   c.room.name!==sp.room.name||state.hold||['emergency','rebuild','recover'].includes(Memory.v13eStatus?.decision?.mode)){
   clear();return false
 }
 const r=sp.room
 if(!m.salvageTrip){
   if(enabled&&sp.store.energy>=25||r.energyAvailable>=Math.min(650,r.energyCapacityAvailable)&&sp.store.energy>=25){
     clear();return false
   }
   m.salvageWait??=now
   if(now-m.salvageWait<12||(m.salvageRetry||0)>now)return false
   m.salvageRetry=now+10
   const p=choose(r.find(FIND_DROPPED_RESOURCES),c.pos,target.pos,r.find(FIND_SOURCES),
     c.store.getFreeCapacity(RESOURCE_ENERGY),c.ticksToLive)
   if(!p)return false
   m.salvageTrip={id:p.id,until:now+2*c.pos.getRangeTo(p)+12}
 }
 const q=Game.getObjectById(m.salvageTrip.id)
 if(!q||q.amount<350+c.store.getFreeCapacity(RESOURCE_ENERGY)||now>m.salvageTrip.until){
   clear();m.salvageRetry=now+50;return false
 }
 if(c.pos.isNearTo(q)){
   if(c.pickup(q)===OK){
     m.salvageTrip.at=now
     walk(c,target.pos,3)
   }
 }else walk(c,q.pos,1)
 return true
}
module.exports={choose,run}

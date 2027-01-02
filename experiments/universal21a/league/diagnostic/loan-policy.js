'use strict'
// Divert at most one of three or more upgraders while the contractor is
// absent. The employer, role, original slot and spawn budget do not change.
function pick(units,target){
 const crew=units.filter(c=>c.memory.role==='u'&&c.getActiveBodyparts(WORK)>0)
 if(crew.length<3)return null
 return crew.filter(c=>c.ticksToLive>180&&c.store.getCapacity(RESOURCE_ENERGY)>=50)
   .sort((a,b)=>a.pos.getRangeTo(target)-b.pos.getRangeTo(target)||a.name.localeCompare(b.name))[0]||null
}
function assign(sp,workers,local,war,piles){
 const r=sp.room,now=Game.time
 if(war?.restart||war?.blockRemote||r.energyCapacityAvailable>=650||!r.controller?.my||
   local.some(c=>!c.spawning&&c.memory.role==='b')||
   ['rebuild','emergency','recover'].includes(Memory.v13eStatus?.decision?.mode))return
 const target=r.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_EXTENSION)
 if(!target)return
 const state=Memory.loan||={}
 if(state.rest>now)return
 const c=state.site===target.id&&workers.find(u=>u.name===state.unit)||pick(workers,target)
 if(!c||workers.filter(u=>u.memory.role==='u'&&u.getActiveBodyparts(WORK)).length<3)return
 const walk=(obj,range)=>c.moveTo(obj,{range,maxRooms:1,reusePath:6,ignoreCreeps:false,plainCost:2,swampCost:10})
 if(state.site!==target.id||state.unit!==c.name)Object.assign(state,{site:target.id,unit:c.name,start:now})
 if(now-state.start>=360||c.ticksToLive<=60){
   state.rest=now+80;delete state.unit;return
 }
 if(c.store.energy){
   if(c.pos.inRangeTo(target,3))c.build(target)
   else walk(target,3)
 }else{
   const mines=r.find(FIND_SOURCES)
   const load=c.store.getFreeCapacity(RESOURCE_ENERGY)
   const q=piles.filter(p=>p.amount>=Math.max(600,load+350)&&mines.some(m=>m.pos.inRangeTo(p,2)))
    .sort((a,b)=>c.pos.getRangeTo(a)+target.pos.getRangeTo(a)-c.pos.getRangeTo(b)-target.pos.getRangeTo(b))[0]
   if(!q){state.rest=now+60;delete state.unit;return}
   if(c.pos.isNearTo(q)){c.pickup(q);walk(target,3)}
   else walk(q,1)
 }
 state.ticks=(state.ticks||0)+1
 return c
}
module.exports={pick,assign}

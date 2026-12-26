'use strict'
// At most one outstanding batch per field. Never hold a loaded truck for a peer.
function stage(trucks,sites,home,go){
 const e=RESOURCE_ENERGY,used=new Set()
 if(!sites.length)return trucks
 const bins=Memory.buffers||(Memory.buffers={})
 const piles=Game.rooms[home].find(FIND_DROPPED_RESOURCES).filter(p=>p.resourceType===e)
 const dist=(t,p)=>Math.max(Math.abs(t.pos.x-p.x),Math.abs(t.pos.y-p.y))
 for(const t of trucks)if(!t.store[e])delete t.memory.relayed
 for(const h of sites){
   const fleet=trucks.filter(t=>!used.has(t)&&t.memory.field===h.field&&t.room.name===home&&t.ticksToLive>60)
   const receiver=(p,range)=>fleet.filter(t=>!t.store[e]&&!t.memory.out&&t.name!==p.sender&&
       dist(t,p)<=range&&!t.fatigue).sort((a,b)=>dist(a,p)-dist(b,p))[0]
   const bin=bins[h.field]
   if(bin){
     const pile=piles.find(p=>p.pos.x===bin.x&&p.pos.y===bin.y)
     if(pile){
       const b=receiver(bin,7)
       if(b&&dist(b,bin)<=1&&b.pickup(pile)===OK){
         b.memory.out=true;b.memory.relayed=true;delete b.memory.dock
         Memory.relays=(Memory.relays||0)+1
         Memory.relayEnergy=(Memory.relayEnergy||0)+Math.min(pile.amount,b.store.getFreeCapacity(e))
         used.add(b)
       }else if(b&&dist(b,bin)>1){
         go(b,pile.pos,1);used.add(b)
       }
       continue
     }
     delete bins[h.field]
   }
   const a=fleet.find(t=>t.memory.out&&t.store[e]>=50&&!t.memory.relayed&&
     dist(t,h.outer)<=1&&dist(t,h.gate)>0&&!piles.some(p=>!dist(t,p.pos)))
   if(!a||!receiver(a.pos,5))continue
   if(a.drop(e)===OK){
     bins[h.field]={x:a.pos.x,y:a.pos.y,sender:a.name}
     Memory.drops=(Memory.drops||0)+1
     Memory.dropped=(Memory.dropped||0)+a.store[e]
     a.memory.out=false;delete a.memory.dock;used.add(a)
   }
 }
 return trucks.filter(t=>!used.has(t))
}
module.exports={stage}

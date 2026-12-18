'use strict'
// Use only the existing remote fleet. Keep checking the real stock, never
// assume a submitted transfer succeeds or let a batch go through twice.
function stage(trucks,P,room,go){
 const e=RESOURCE_ENERGY,h=P.sites[0],state=Memory.station||(Memory.station={drops:0,dropped:0,picked:0,pickups:0})
 const pos=new RoomPosition(h.x,h.y,room.name),used=new Set()
 const depot=P.container&&room.find(FIND_STRUCTURES).find(s=>s.structureType===STRUCTURE_CONTAINER&&s.pos.isEqualTo(pos))
 if(P.container&&!depot)return trucks
 const fleet=trucks.filter(t=>t.room.name===room.name&&P.lines.includes(t.memory.field)&&t.ticksToLive>60)
 if(state.sender&&!fleet.some(t=>t.name===state.sender&&t.pos.inRangeTo(pos,2)))delete state.sender
 const pile=!P.container&&state.bin&&room.find(FIND_DROPPED_RESOURCES).find(p=>p.resourceType===e&&
   p.pos.x===state.bin.x&&p.pos.y===state.bin.y)
 const stock=depot?depot.store[e]:pile?pile.amount:0
 if(!stock)delete state.bin
 const target=pile?pile.pos:pos
 const receiver=fleet.filter(t=>!t.store[e]&&!t.memory.out&&!t.fatigue&&t.name!==state.sender&&t.pos.inRangeTo(target,stock?7:5))
   .sort((a,b)=>a.pos.getRangeTo(target)-b.pos.getRangeTo(target))[0]
 if(stock&&receiver){
   const t=receiver
   if(!t.pos.isNearTo(target)){go(t,target,1);used.add(t)}
   else if((depot?t.withdraw(depot,e):t.pickup(pile))===OK){
     if(!depot){state.pickups++;state.picked+=Math.min(stock,t.store.getFreeCapacity(e))}
     t.memory.out=true;t.memory.relayed=true;delete t.memory.dock
     used.add(t)
   }
 }
 // Leave a clear path when the next truck is far away. With a container
 // multiple loads can be stored. Ground piles are limited to a single batch.
 if(receiver&&(depot?stock<450:!stock)){
   const a=fleet.find(t=>!used.has(t)&&t.memory.out&&t.store[e]>=50&&!t.memory.relayed&&t.pos.isNearTo(pos)&&
     (depot||!t.pos.lookFor(LOOK_RESOURCES).length))
   if(a&&(depot?a.transfer(depot,e):a.drop(e))===OK){
     state.sender=a.name
     if(!depot){
       state.drops++;state.dropped+=a.store[e]
       state.bin={x:a.pos.x,y:a.pos.y}
     }
     a.memory.out=false;delete a.memory.dock;used.add(a)
   }
 }
 if(!stock&&!used.size)delete state.sender
 return trucks.filter(t=>!used.has(t))
}
module.exports={stage}

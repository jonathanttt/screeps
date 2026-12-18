'use strict'
// Trial a short handoff zone at an actual crossing. No queue or construction.
// A handoff must advance a load toward a hungry controller worker and free
// the upstream truck to turn around; both must be able to move this tick.
function stage(trucks,workers,controller,fields,travel,go){
  const E=RESOURCE_ENERGY,now=Game.time
  const h=Memory.station14||(Memory.station14={})
  if(h.until && h.until<=now){
    if(h.uses<2){
      h.avoid=[h.x,h.y];h.retry=now+600
      delete h.until
    }else{h.until=now+600;h.uses=0}
  }
  const hungry=workers.find(u=>u.pos.inRangeTo(controller,3)&&u.store[E]<u.getActiveBodyparts(WORK)*6)
  if(!hungry)return
  const inRoom=t=>t.room.name===controller.pos.roomName&&!t.fatigue&&t.ticksToLive>90
  const free=trucks.filter(t=>inRoom(t)&&!t.store[E]&&!t.memory.out)
  if(!free.length)return
  for(const a of trucks){
    const m=a.memory,qty=a.store[E]
    if(!inRoom(a)||!m.out||qty<100||m.refill||m.relayed14)continue
    const x=a.pos.x,y=a.pos.y,d=a.pos.getRangeTo(controller)
    if(x<2||x>47||y<2||y>47||d<8)continue
    if(h.until && Math.max(Math.abs(h.x-x),Math.abs(h.y-y))>3)continue
    if(h.retry>now && Math.max(Math.abs(h.avoid[0]-x),Math.abs(h.avoid[1]-y))<=3)continue
    const f=fields.find(o=>o.i===m.field)
    if(!f||f.delivery<25||a.pos.inRangeTo(f.bay,4))continue
    const b=free.find(t=>t.memory.field===m.field&&t.store.getFreeCapacity(E)>=qty&&
      t.pos.isNearTo(a)&&t.pos.getRangeTo(controller)<d)
    if(!b||a.transfer(b,E,qty)!==OK)continue
    if(!h.until){h.x=x;h.y=y;h.until=now+600;h.uses=0}
    h.uses++
    delete m.tripStart;delete b.memory.tripStart
    m.out=false;b.memory.out=true;b.memory.relayed14=true
    delete m.dock;delete b.memory.dock
    travel(a,f.bay,f);go(b,hungry.pos,1)
    Memory.relays=(Memory.relays||0)+1
    Memory.relayEnergy=(Memory.relayEnergy||0)+qty
    return b
  }
}
module.exports={stage}

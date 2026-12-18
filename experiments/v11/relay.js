'use strict'
// Split at two adjacent tiles of the planned route. The loaded inbound
// carrier stays on the mine side and the empty carrier on the home side.
// Both return to their own segment after a handoff. No ground drops.
function stage(trucks,sites,home,go){
  const e=RESOURCE_ENERGY,used=new Set()
  for(const t of trucks){
    if(!t.store[e])delete t.memory.relayed
    if(t.room.name!==home)delete t.memory.bypass
  }
  for(const h of sites){
    const near=(t,p)=>Math.max(Math.abs(t.pos.x-p.x),Math.abs(t.pos.y-p.y))
    const eligible=t=>!used.has(t)&&t.memory.field===h.field&&t.room.name===home&&
      !t.memory.bypass&&!t.memory.relayed&&!t.fatigue&&t.ticksToLive>60
    const choose=(p,filter)=>trucks.filter(t=>eligible(t)&&filter(t)&&near(t,p)<=4)
      .sort((a,b)=>near(a,p)-near(b,p))[0]
    const a=choose(h.outer,t=>t.memory.out&&t.store[e]>0)
    if(!a)continue
    const b=choose(h.inner,t=>!t.memory.out&&!t.store[e]&&t.store.getFreeCapacity(e)>=a.store[e])
    if(!b)continue
    for(const t of [a,b]){
      const m=t.memory
      if(m.lastMeet!==Game.time-1)m.wait=0
      m.lastMeet=Game.time;m.wait++
    }
    if(a.pos.isNearTo(b)&&a.transfer(b,e)===OK){
      a.memory.out=false;b.memory.out=true;b.memory.relayed=true
      delete a.memory.dock;delete b.memory.dock
      a.memory.wait=b.memory.wait=0
      Memory.relays=(Memory.relays||0)+1
      Memory.gateRelays=(Memory.gateRelays||0)+1
      Memory.relayEnergy=(Memory.relayEnergy||0)+a.store[e]
    }else if(Math.max(a.memory.wait,b.memory.wait)>5){
      a.memory.bypass=b.memory.bypass=true
      Memory.gateTimeouts=(Memory.gateTimeouts||0)+1
      continue
    }else{
      const pos=p=>new RoomPosition(p.x,p.y,home)
      go(a,pos(h.outer));go(b,pos(h.inner))
    }
    used.add(a);used.add(b)
  }
  return trucks.filter(t=>!used.has(t))
}
module.exports={stage}

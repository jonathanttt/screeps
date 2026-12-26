'use strict'
// A virtual cross-dock on the home side. Never park a truck waiting for a peer.
function station(path,terrain){
  const leg=path.filter(p=>p[0]===0)
  if(leg.length<12)return null
  let best=null,score=Infinity
  for(let i=4;i<leg.length-4;i++){
    const [,x,y]=leg[i]
    if(x<3||x>46||y<3||y>46)continue
    let walls=0
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)
      if(terrain[a+50*b]==='1')walls++
    const s=Math.abs(i-leg.length/2)+walls*3+(terrain[x+50*y]==='2'?5:0)
    if(s<score){best={x,y};score=s}
  }
  return best
}
function relay(trucks,hubs,home){
  const used=new Set(), E=RESOURCE_ENERGY
  // A batch can change hands only once. Clear the lock after delivery.
  for(const t of trucks)if(!t.store[E])delete t.memory.relayed
  for(const a of trucks){
    const i=a.memory.field,h=hubs[i]
    if(!h||a.memory.relayed||used.has(a)||!a.memory.out||!a.store[E]||a.room.name!==home||
      Math.max(Math.abs(a.pos.x-h.x),Math.abs(a.pos.y-h.y))>4)continue
    const b=trucks.find(t=>!used.has(t)&&t.memory.field===i&&!t.memory.out&&
      t.room.name===home&&!t.store[E]&&t.store.getFreeCapacity(E)>=a.store[E]&&
      t.ticksToLive>60&&a.pos.isNearTo(t))
    if(!b||a.transfer(b,E)!==OK)continue
    b.memory.relayed=true;b.memory.out=true;a.memory.out=false
    delete a.memory.dock;delete b.memory.dock
    used.add(a);used.add(b)
    Memory.relays=(Memory.relays||0)+1
    Memory.relayEnergy=(Memory.relayEnergy||0)+a.store[E]
  }
  return trucks.filter(c=>!used.has(c))
}
module.exports={station,relay}

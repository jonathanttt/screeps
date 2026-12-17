'use strict'
// A carrier commits at the fork, then returns to its assigned mine after unloading.
// Evaluate both docks in ticks of work left and account for inbound cargo once.
const p=require('plan'), E=RESOURCE_ENERGY
module.exports=function prepare(crew,piles,pt){
  const docks=p.docks.map(d=>pt(...d))
  const workers=[0,1].map(i=>crew.filter(u=>!u.spawning && u.memory.role==='upgrader' &&
    u.memory.route===i && !u.memory.haulStart && u.pos.inRangeTo(docks[i],2)))
  const stock=workers.map((list,i)=>list.reduce((n,u)=>n+u.store[E],0)+piles.reduce((n,o)=>n+(o.pos.isEqualTo(docks[i])?o.amount:0),0))
  for(const t of crew){
    if(t.memory.role!=='carrier'||t.spawning)continue
    if(!t.store[E]||!t.memory.out){delete t.memory.dock;continue}
    if(t.memory.dock!=null)stock[t.memory.dock]+=t.store[E]
  }
  return (t,side)=>{
    if(t.memory.dock!=null)return t.memory.dock
    if(!t.store[E]||Game.time<p.routeFrom||t.pos.y<24||t.pos.getRangeTo(docks[side])>7)return side
    const other=1-side
    const cover=i=>stock[i]/(2*Math.max(1,workers[i].length))
    const detour=t.pos.getRangeTo(docks[other])-t.pos.getRangeTo(docks[side])
    const divert=workers[other].length>0 && detour<=p.maxExtra &&
      cover(side)-cover(other)>p.routeGap+Math.max(0,detour)
    const dest=divert?other:side
    if(divert)Memory.reroutes=(Memory.reroutes||0)+1
    t.memory.dock=dest
    stock[dest]+=t.store[E]
    return dest
  }
}

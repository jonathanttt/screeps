'use strict'
// Once mature, prefer shared service alleys, not fixed tiles from another map.
// A fully mobile 1:1 hauler gains no travel ticks on plain roads. Observe
// fatigue after a loaded step and amortize actual waiting over recent visits.
const key=p=>p.y*50+p.x
const span=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
function observe(state,crew,room) {
  const x=state.layout21||(state.layout21={wait:{},steps:0,slow:0,roads:0,extensions:0})
  if(Game.time%250===0)for(const id in x.wait){
    x.wait[id]=Math.floor(x.wait[id]*0.6)
    if(!x.wait[id])delete x.wait[id]
  }
  for(const c of crew){
    if(c.spawning||c.memory.role!=='c'||c.room.name!==room.name||!c.store[RESOURCE_ENERGY])continue
    const i=key(c.pos),was=state.last[c.name]
    if(was===i||was==null)continue
    x.steps++
    if(!c.fatigue)continue
    const recovery=c.getActiveBodyparts(MOVE)*2
    if(!recovery)continue
    const delay=Math.ceil(c.fatigue/recovery)
    x.wait[i]=(x.wait[i]||0)+delay
    x.slow+=delay
  }
}
function road(state,room,sp,P,roads,busy) {
  const x=state.layout21
  if(Game.time<x.review)return
  x.review=Game.time+50
  let best=0,point
  for(const id in x.wait){
    const delay=x.wait[id],visits=state.heat[id]||0,a=id%50,b=Math.floor(id/50)
    if(delay<12||visits<10||a<2||b<2||a>47||b>47||busy.has(+id))continue
    const p=new RoomPosition(a,b,room.name)
    if(span(p,room.controller.pos)<=3)continue
    const cost=P.terrain[0][id]==='2'?1500:300
    const trunk=roads.some(r=>span(p,r.pos)===1)
    const score=delay*(trunk?1.25:1)/(cost*(1+span(sp.pos,p)/15))
    if(score>best){best=score;point=p}
  }
  return point
}
// Reward a free, close tile from which one carrier can charge multiple
// buildings. Keep all existing route and ring checks in the parent planner.
function access(p,ring,sp,map,extensions,roads) {
  let best=0
  for(const tile of ring){
    const adjacent=extensions.filter(o=>span(tile,o.pos)===1).length
    const shared=Number(span(tile,sp.pos)===1)+adjacent
    if(!shared)continue
    const road=roads.some(o=>key(tile)===key(o.pos))
    const value=Math.min(3,shared)*2+(road?1:0)-(map[key(tile)]==='2'&&!road?3:0)
    best=Math.max(best,value)
  }
  return best
}
module.exports={observe,road,access}

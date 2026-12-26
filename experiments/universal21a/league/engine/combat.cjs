'use strict'
// Observer only. A reported HEAL amount includes overheal. Never turn it
// into extra score. Record net HP gains once per target, even with support.
function monitor(size=3){
  let last=new Map()
  const sides=Array.from({length:size},()=>({
    salvos:0, self:0, support:0, dual:0, withdraw:0, netHpGained:0
  }))
  return function step({all,logs,owner,C}){
    const next=new Map()
    for(const o of all)if(o.type==='creep'&&!o.spawning){
      const i=owner(o)
      if(sides[i])next.set(o._id,{i,hp:o.hits,room:o.room,x:o.x,y:o.y})
    }
    const heals=new Map(),shots=new Map(),helped=new Set()
    for(const raw of logs){
      if(!raw||raw==='[]')continue
      for(const {event,objectId:id,data} of Array.isArray(raw)?raw:JSON.parse(raw)){
        if(event!==C.EVENT_HEAL&&event!==C.EVENT_ATTACK)continue
        const a=last.get(id),b=last.get(data.targetId)
        if(!a||!b)continue
        if(event===C.EVENT_HEAL&&a.i===b.i){
          heals.set(id,data.targetId)
          helped.add(data.targetId)
        }else if(event===C.EVENT_ATTACK&&a.i!==b.i&&
            (data.attackType===C.EVENT_ATTACK_TYPE_RANGED||data.attackType===C.EVENT_ATTACK_TYPE_RANGED_MASS)){
          if(!shots.has(id))shots.set(id,[])
          shots.get(id).push(b)
        }
      }
    }
    for(const [id,targets] of shots){
      const a=last.get(id),s=sides[a.i],b=next.get(id)
      s.salvos++
      if(!heals.has(id))continue
      s.dual++
      // Freeze victims at their prior positions. Count increased minimum
      // distance due to the shooter's own step only, without inferring intent.
      const gap=p=>Math.min(...targets.map(t=>Math.max(Math.abs(p.x-t.x),Math.abs(p.y-t.y))))
      if(b&&b.room===a.room&&gap(b)>gap(a))s.withdraw++
    }
    for(const [id,target] of heals)sides[last.get(id).i][id===target?'self':'support']++
    for(const id of helped){
      const a=last.get(id),b=next.get(id)
      if(b)sides[a.i].netHpGained+=Math.max(0,b.hp-a.hp)
    }
    last=next
    return sides
  }
}
module.exports={monitor}

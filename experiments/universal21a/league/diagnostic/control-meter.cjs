'use strict'
const assert=require('node:assert/strict')
function create(rooms,players,owner,C,seat){
  const data={},home=rooms[players[seat].room],byId=new Map()
  const stats=r=>data[r]||=( {present:0,near:0,double:0,mixed:0,mine:0,rivals:0,reserve:0,foreign:0,
    shot:0,rv:0,cost:0,credited:0} )
  const known=new Set(),origins={}
  let sources
  return (t,all,logs,mem)=>{
    const me=mem[seat]
    if(!sources)sources=all.filter(x=>x.type==='source'&&x.room!==home)
    const miners=new Map(),foes=new Map(),present=new Set(),adjacent=new Set(),shared=new Set(),single=new Set()
    if(t)for(const [j,raw] of logs.entries()){
      if(!raw||raw==='[]'||rooms[j]===home)continue
      for(const {objectId,event,data:e} of JSON.parse(raw)){
        if(!byId.has(objectId))continue
        if(event===C.EVENT_HARVEST)stats(rooms[j])[byId.get(objectId)===seat?'mine':'rivals']+=e.amount
        if(event===C.EVENT_ATTACK&&byId.get(objectId)===seat)stats(rooms[j]).shot++
      }
    }
    byId.clear()
    for(const x of all){
      const r=x.room
      if(x.type==='controller'&&x.reservation&&t&&r!==home){
        stats(r)[owner(x.reservation)===seat?'reserve':'foreign']++
      }
      if(x.type!=='creep')continue
      const p=owner(x)
      byId.set(x._id,p)
      const m=mem[p]?.creeps?.[x.name]
      if(x.spawning&&!known.has(x._id)){
        known.add(x._id)
        if(t&&p===seat&&m?.role==='rv'){
          stats(m.target).rv++
          stats(m.target).cost+=x.body.reduce((s,b)=>s+C.BODYPART_COST[b.type],0)
        }
      }
      if(!t||x.spawning||r===home||m?.role!=='rm')continue
      if(p===seat)present.add(r)
      for(const a of sources)if(a.room===r&&Math.max(Math.abs(a.x-x.x),Math.abs(a.y-x.y))<=1)
        (p===seat?miners:foes).set(a._id,r)
    }
    for(const [id,r] of miners){
      if(adjacent.has(r))single.add(r)
      adjacent.add(r)
      if(foes.has(id))shared.add(r)
    }
    for(const r of present)stats(r).present++
    for(const r of adjacent)stats(r).near++
    for(const r of single)stats(r).double++
    for(const r of shared)stats(r).mixed++
    for(const [r,a] of Object.entries(me.v13e.outposts.rooms)){
      origins[r]??=t?0:a.back
      if(a.back||data[r])stats(r).credited=a.back-origins[r]
    }
    for(const v of Object.values(data))assert(v.near<=v.present&&v.double<=v.near)
    return data
  }
}
module.exports={create}

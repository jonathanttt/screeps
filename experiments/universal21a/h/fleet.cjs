'use strict'
// Read only. One snapshot after each tick, previous physical state for decisions.
// These matches have no renewals or boosted workers. The engine projection omits
// ageTime. Infer TTL from the first non-spawning tick, never from the creep name.
function counter(){return {ticks:0,short:0,gate:0,fullWork:0,add:0,reasons:{},sole:0}}
function tally(a,d){
  a.ticks++
  a.add+=Number(d.add)
  if(!d.short)return
  a.short++
  a.gate+=Number(d.gate)
  a.fullWork+=Number(d.gate&&d.work>=10)
  a.sole+=Number(d.sole)
  a.reasons[d.reason]=(a.reasons[d.reason]||0)+1
}
function classify(s,v,h,busy,visible){
  const r=s.remote||{},b=s.budget||{},lines=r.fleetD||[]
  // Exactly the extra truck branch, exclude the separate first-truck rule.
  const short=lines.some(l=>l.miners>0&&l.capacity>0&&l.capacity<l.goal&&l.trucks<7)
  const gate=short&&h.m<3,add=r.spawned==='rc'
  const dest=v.outposts?.rooms?.[r.target]
  const price=Math.min(7,Math.floor(s.capacity/100))*100
  let reason='wait'
  if(add)reason='added'
  else if(!short)reason='wait'
  else if(r.policy==='recall'||s.wartime?.blockRemote||s.wartime?.pause||s.wartime?.restart)reason='hold'
  else if(!r.ready)reason='ready'
  else if(busy)reason='busy'
  else if(s.energy<50||s.capacity<300)reason='energy'
  else if(r.policy!=='open'||dest?.alarm)reason='hold'
  else if(!r.target||!dest||!visible&&s.tick-dest.seen>100)reason='path'
  else if(b.remote==='rc'){
    if(b.blocked)reason='payback'
    else if(s.energy<price)reason='energy'
    else if(b.winner)reason='home'
  }else if(b.remote||r.spawned)reason='otherOrder'
  else if(!h.u)reason='upgraders'
  else if(h.c<2)reason='carriers'
  else if(gate)reason='miners'
  // Only measured gates, not a counterfactual guarantee of a successful spawn.
  const sole=reason==='miners'&&s.energy>=price&&!b.home&&!b.winner&&
    lines.some(l=>l.miners&&l.capacity>0&&l.capacity<l.goal*.65&&l.trucks<7)
  return {reason,...h,capacity:lines.reduce((n,l)=>n+l.capacity,0),
    goal:lines.reduce((n,l)=>n+l.goal,0),short,gate,add,sole}
}
function create(rooms,players,candidate,owner,C){
  const home=rooms[players[candidate].room]
  let previous=new Map(),busy=false,visible=new Set(),last=0
  const total=counter(),late=counter(),segments=[]
  let at10k=null
  function step(tick,all,mem){
    if(tick!==last+1)throw Error('Missing fleet observation')
    last=tick
    const h={m:0,c:0,u:0,work:0},s=mem.v13eStatus||{}
    for(const p of previous.values()){
      if(p.room!==home||p.born===null||tick-p.born>=C.CREEP_LIFE_TIME-145)continue
      const m=mem.creeps?.[p.name]
      if(!m?.v13e||m.remote||m.evacHome)continue
      if(m.role==='m'){h.m++;h.work+=p.work}
      else if(m.role==='c')h.c++
      else if(m.role==='u')h.u++
    }
    const d=classify(s,mem.v13e||{},h,busy,visible.has(s.remote?.target))
    const next=new Map()
    visible=new Set()
    busy=false
    for(const o of all){
      if(o.type!=='creep'||owner(o)!==candidate)continue
      if(o.spawning&&o.room===home)busy=true
      visible.add(o.room)
      const old=previous.get(o._id)
      const work=old?.work??o.body.filter(b=>b.type===C.WORK).length
      next.set(o._id,{room:o.room,name:o.name,work,born:o.spawning?null:(old?.born??tick)})
    }
    previous=next
    if(tick===10000)at10k=d
    tally(total,d)
    if(tick>9000&&tick<=12000)tally(late,d)
    const i=Math.floor((tick-1)/1000)
    tally(segments[i]||(segments[i]=counter()),d)
    return d
  }
  function snapshot(){return {total,late,segments,at10k}}
  return {step,snapshot}
}
module.exports={create,classify}

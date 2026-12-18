'use strict'
// Optional staffing policy. The caller retains ownership of spawn requests,
// infrastructure/scout priorities and the existing energy refill calculation.
// Never retire an incumbent, move its load or give it a new job.
function select(roster,crew,sp,mask,next) {
  if(sp.spawning || sp.room.controller.level<3) return next
  const open=s=>s.field<2 || (mask & (1<<s.field))
  const seats=new Map(), cover=new Map()
  const group=(role,field)=>role==='u'||role==='w'?'up':role+field
  for(const c of crew){
    const {key,role,field}=c.memory
    if(!key)continue
    // A key can have one dying worker and one successor in production.
    // Both count as occupied, but the successor does not cover the route yet.
    if(seats.has(key)) seats.set(key,null)
    else seats.set(key,c)
    if(c.spawning)continue
    const k=group(role,field)
    cover.set(k,(cover.get(k)||0)+1)
  }
  // Repair a broken link before adding capacity to a healthy one. Original
  // order breaks ties, and all vacancies precede speculative replacements.
  function priority(s){
    if(s.role==='u'||s.role==='w')return (cover.get('up')||0)<2?2:6
    const n=cover.get(group(s.role,s.field))||0
    return (s.field<2?0:1)+(n===0?0:n===1?2:4)
  }
  let vacancy,rank=Infinity
  for(const s of roster){
    if(!open(s)||seats.has(s.key))continue
    const p=priority(s)
    if(p<rank){vacancy=s;rank=p}
  }
  if(vacancy)return vacancy
  // Use spare production time only. For ordinary bodies of 12 or 18 ticks
  // this gives staggered leads of 5–11 or 9–17 ticks by slot, never more.
  // TTL < duration prevents two active occupants of the same post even if
  // the spawn finishes exactly on schedule. Movement is not prepaid.
  let pick,deadline=Infinity
  for(const s of roster){
    const c=seats.get(s.key)
    if(!open(s)||!c||c.spawning||!(c.ticksToLive>0))continue
    const duration=s.body.length*CREEP_SPAWN_TIME
    const phase=(s.slot+2*s.field)%3
    const lead=duration-1-Math.floor(duration/4)*phase
    if(c.ticksToLive>lead)continue
    const cost=s.body.reduce((n,k)=>n+BODYPART_COST[k],0)
    if(sp.room.energyAvailable<cost+100)continue
    if(c.ticksToLive<deadline){pick=s;deadline=c.ticksToLive}
  }
  return pick
}
module.exports={select}

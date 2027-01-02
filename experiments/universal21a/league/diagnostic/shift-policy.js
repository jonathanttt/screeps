'use strict'
// Use previous tick's live positions before either military department bids.
// The limit is a production floor. The ordinary home budget can still grow.
function quote(cap,distance,crew){
  if(cap<500||!Number.isFinite(distance))return
  const parts=(c,type)=>c.body.filter(p=>p.type===type&&p.hits!==0).length
  const team=crew.filter(c=>c.memory.role==='u'||c.memory.role==='w')
  const lead=Math.min(190,Math.ceil(distance*1.4)+72)
  const due=team.filter(c=>!c.spawning&&c.ticksToLive<=lead)
  const future=team.filter(c=>!due.includes(c)).reduce((n,c)=>n+parts(c,WORK),0)
  if(future>=12||!team.length)return
  // No speculative expansion into a colony that has never supported a cohort.
  if(!due.length&&future>=9)return
  const min=Math.min(4,Math.floor((cap-50)/150))
  const w=Math.min(min,Math.max(2,13-future))
  const carry=cap>=150*w+100?2:1
  const price=150*w+50*carry
  const used=new Set(team.map(c=>c.memory.slot))
  let slot=0
  while(used.has(slot))slot++
  return {lead,future,eta:due.length?Math.min(...due.map(c=>c.ticksToLive)):0,price,w,carry,slot}
}
function plan(sp,own,j,before){
  const room=sp.room,now=Game.time
  if(!before?.ok||before.tick!==now-1||!before.paths||room.controller.level<3||room.controller.level>=8||
    before.wartime?.pause||before.wartime?.restart||before.wartime?.blockRemote||before.defense?.deficit>0||
    j.floor||j.relief||j.hold||j.coverBid||j.due||j.reserve||sp.spawning)return
  const crew=own.filter(c=>c.memory.v13e&&!c.memory.remote&&c.room.name===room.name)
  const ok=role=>crew.filter(c=>c.memory.role===role&&!c.spawning&&c.ticksToLive>50).length
  if(ok('m')<before.paths.sources.length||ok('c')<3||j.work<8)return
  const offer=quote(room.energyCapacityAvailable,before.paths.costs[4],crew)
  if(!offer||offer.slot>=(Memory.shift?.seats??0))return
  const s=Memory.shift
  // Waiting for a dedicated body is bounded. Leave the spawn open for
  // other departments if the room cannot make up the shortfall.
  if(room.energyAvailable<offer.price){
    if(room.energyAvailable<offer.price-250||s.until>now)return
    if(!s.since||now-s.last>1)s.since=now
    if(now-s.since>=22){s.until=now+60;return}
    s.wait=(s.wait||0)+1
  }else delete s.since
  j.shift=offer
  j.due='u'
  j.reserve=offer.price
  j.reason='upgrade-handoff'
  s.first??=now
  s.last=now
  s.bids=(s.bids||0)+1
}
function order(seats,fields){
  const s=Memory.shift||={}
  s.seats=seats
  const q=Memory.v21i.j.shift
  if(!q||q.slot>=seats||!fields.length)return
  const {slot,w,carry}=q,field=slot%fields.length,key='u'+field+'-'+slot
  const body=[...Array(w).fill(WORK),...Array(carry).fill(CARRY),...Array(w).fill(MOVE)]
  return {name:key+'-'+Game.time,body,memory:{role:'u',field,slot,key,shift:true},scaled:true}
}
module.exports={quote,plan,order}

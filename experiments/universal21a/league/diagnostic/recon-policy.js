'use strict'
// Run after the ordinary room book refresh. No remote Room object is
// consulted unless the engine gives us vision on this tick.
function plan(scouts,book,now,visit){
  const a=Memory.rivalIntel||={rooms:{},attempts:{},started:0,seen:0,expired:0,lost:0}
  for(const room of Object.values(Game.rooms)){
    const c=room.controller
    if(!c?.owner||c.my)continue
    a.rooms[room.name]={user:c.owner.username,level:c.level,progress:c.progress||0,time:now}
  }
  if(!visit)return
  if(a.job){
    const {unit,dest,until}=a.job
    if(Game.rooms[dest])a.seen++
    else if(!scouts.some(c=>c.name===unit))a.lost++
    else if(now>=until)a.expired++
    else return a.job
    delete a.job
  }
  if(a.next>now||scouts.length<2)return
  const available=scouts.filter(c=>!c.spawning&&c.ticksToLive>210)
  if(!available.length)return
  const candidates=Object.keys(book).filter(n=>book[n].closed&&!Game.rooms[n]&&
    (!a.rooms[n]||now-a.rooms[n].time>900)&&!(a.attempts[n]>now))
  if(!candidates.length)return
  const dest=candidates.sort((u,v)=>book[u].seen-book[v].seen)[0]
  const dist=c=>Game.map.getRoomLinearDistance(c.room.name,dest)
  const unit=available.sort((u,v)=>dist(u)-dist(v))[0].name
  a.started++
  a.attempts[dest]=now+500
  a.next=now+130
  return a.job={unit,dest,until:now+200}
}
module.exports={plan}

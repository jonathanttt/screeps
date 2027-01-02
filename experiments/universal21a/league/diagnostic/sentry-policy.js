'use strict'
// Read only rooms we can see. A loaded passer-by does not identify a mine.
function observe(book,rooms,now){
  for(const r of Object.values(rooms)){
    const b=book[r.name]
    if(!b||r.controller?.owner||r.controller?.safeMode||b.protected)continue
    const workers=r.find(FIND_HOSTILE_CREEPS).filter(c=>!c.spawning&&
      c.getActiveBodyparts(WORK)&&!c.getActiveBodyparts(ATTACK)&&!c.getActiveBodyparts(RANGED_ATTACK))
    if(!workers.length)continue
    const sources=r.find(FIND_SOURCES)
    for(const c of workers){
      const src=sources.find(s=>s.pos.isNearTo(c))
      if(!src)continue
      const w=c.getActiveBodyparts(WORK)
      const p=b.mine
      if(p&&p.id!==src.id&&now-p.at<=60&&p.work>=w)continue
      const old=p&&p.id===src.id&&now-p.at<180?p:null
      if(old?.at===now)continue
      b.mine={id:src.id,x:src.pos.x,y:src.pos.y,work:w,at:now,
        count:Math.min(500,(old?.count||0)+1)}
    }
  }
}
// A confirmed mining post is worth covering after the miner retreats.
// Do not recruit for an empty room, forgo a rescue, or enter an owned room.
function stay(c,b,now){
  if(!b?.mine||b.protected||c.spawning)return false
  const p=b.mine
  return now-p.at<=360&&p.count>=4&&now-c.memory.sent<=870&&
    c.ticksToLive>45&&c.hits*2>=c.hitsMax&&c.getActiveBodyparts(RANGED_ATTACK)>0
}
function purchase(b,room,now,healing){
  const p=b.mine
  // Never hold up the rest of the queue while saving for a larger body.
  const qualified=p?.count>=4&&now-p.at<=125&&b.guards<=1&&p.work>=2
  if(qualified)b.firstSentry??=now
  const sustain=healing&&qualified&&room.energyAvailable>=500
  if(sustain)b.firstMedicBid??=now
  return sustain?[MOVE,RANGED_ATTACK,MOVE,HEAL]:[MOVE,RANGED_ATTACK]
}
function cover(c,b,now){
  if(!stay(c,b,now)||c.room.name!==c.memory.target)return false
  const enemies=c.room.find(FIND_HOSTILE_CREEPS)
  const point=new RoomPosition(b.mine.x,b.mine.y,c.room.name)
  const dist=t=>c.pos.getRangeTo(t)
  const power=(t,k)=>t.getActiveBodyparts(k)
  const threats=enemies.filter(t=>power(t,ATTACK)||power(t,RANGED_ATTACK))
  const friends=c.room.find(FIND_MY_CREEPS)
  // Do not pin a fighter to a deposit we have already secured.
  if(now-b.mine.at>50&&friends.some(t=>t.pos.isNearTo(point)&&power(t,WORK)))return false
  const volley=threats.reduce((n,t)=>n+(dist(t)<=4?10*power(t,RANGED_ATTACK):0)+
    (dist(t)<=2?30*power(t,ATTACK):0),0)
  if(volley>12*power(c,HEAL)){
    const goals=threats.filter(t=>dist(t)<=4).map(t=>({pos:t.pos,range:power(t,RANGED_ATTACK)?4:2}))
    const p=PathFinder.search(c.pos,goals,{maxRooms:1,maxOps:180,flee:true,swampCost:10}).path[0]
    if(p&&p.x>0&&p.y>0&&p.x<49&&p.y<49){
      c.move(c.pos.getDirectionTo(p))
      return true
    }
    return false
  }
  if(dist(point)>2)c.moveTo(point,{range:2,reusePath:4,maxRooms:1})
  return true
}
module.exports={observe,stay,purchase,cover}

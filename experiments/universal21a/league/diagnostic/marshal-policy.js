'use strict'
// One spawn per colony in this arena. Discard unselected closures every tick.
let bids=[]
function begin(){bids=[]}
function offer(memory,body,commit){
  const cost=body.reduce((n,k)=>n+BODYPART_COST[k],0)
  bids.push({press:!!memory.press,tag:memory.v21i,target:memory.target,cost,commit})
}
function reach(c){
  return c.getActiveBodyparts(RANGED_ATTACK)?3:c.getActiveBodyparts(ATTACK)?1:0
}
function eta(c,t){
  const gap=Math.max(0,c.pos.getRangeTo(t)-reach(c))
  if(!gap)return 0
  const move=c.getActiveBodyparts(MOVE)
  if(!move)return Infinity
  return gap+Math.ceil(c.fatigue/(move*2))
}
// Optimistic straight-line contact times, not terrain-aware path lengths.
// A guard must actually be in the room and able to engage the pursuer.
function exposure(room){
  const out={load:0,risk:0,workers:0,covered:0}
  if(!room)return out
  const team=room.find(FIND_MY_CREEPS).filter(c=>!c.spawning)
  const guards=team.filter(reach)
  const enemies=room.find(FIND_HOSTILE_CREEPS).filter(c=>!c.spawning&&reach(c))
  for(const client of team){
    if(!client.memory.remote||reach(client))continue
    const energy=client.store?.energy||0
    out.load+=energy
    const threats=enemies.filter(c=>eta(c,client)<=10)
    if(!threats.length)continue
    if(threats.every(c=>guards.some(g=>eta(g,c)<=eta(c,client))))out.covered++
    else{
      out.risk+=energy
      out.workers+=client.getActiveBodyparts(WORK)
    }
  }
  return out
}
function industry(b,now){
  const p=b?.mine
  if(!p||p.count<4||now-p.at>125||b.protected||b.guards>1)return 0
  return Math.min(10,p.work*2)*Math.max(0,150-(now-p.at))-b.guards*180
}
function rank(b,now){
  const reach=industry(b,now)
  const owner=b.operator
  if(!owner||!reach)return 0
  const rooms=new Set()
  for(const [key,p] of Object.entries(Memory.press.book))
    if(p.operator===owner&&industry(p,now)>0)rooms.add(key)
  return reach+Math.max(0,rooms.size-1)*450
}
function identify(book,now){
  for(const room of Object.values(Game.rooms)){
    const b=book[room.name],p=b?.mine
    if(p?.at!==now)continue
    // Match only the worker actually observed at this source.
    const c=room.find(FIND_HOSTILE_CREEPS).find(x=>!x.spawning&&
      Math.max(Math.abs(x.pos.x-p.x),Math.abs(x.pos.y-p.y))<=1&&
      x.getActiveBodyparts(WORK)===p.work&&!reach(x))
    b.operator=c?.owner?.username||null
  }
}
function choose(raid,guard,x,value){
  if(!guard||!raid)return 'single'
  if(guard.tag==='recon')return 'raid-before-scout'
  if(x.risk||x.workers)return 'cover-exposed'
  if(value>raid.cost)return 'raid-mine'
  return x.covered?'raid-covered':'cover-unconfirmed'
}
function finish(){
  const batch=bids
  bids=[]
  if(!batch.length||Memory.v13e?.lastSpawn===Game.time)return
  const raid=batch.find(b=>b.commit&&b.press)
  const guard=batch.find(b=>!b.press)
  const x=exposure(Game.rooms[guard?.target])
  const value=industry(Memory.press?.book?.[raid?.target],Game.time)
  const why=choose(raid,guard,x,value)
  const order=batch.length===1?batch:why.startsWith('raid')?[raid,guard]:[guard,raid]
  const paid=order.find(o=>o.commit())
  Memory.marshal={tick:Game.time,why,...x,value,raid:raid?.cost||0,guard:guard?.cost||0,
    winner:paid?(paid.press?'raid':'block'):'none',cost:paid?.cost||0,target:paid?.target||null}
}
module.exports={begin,offer,finish,choose,industry,exposure,identify,rank}

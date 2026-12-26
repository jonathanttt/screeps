'use strict'
// Reverse Dijkstra. A move pays the terrain cost of the tile entered.
// Integer buckets avoid a heap and allow several equal-cost unloading tiles.
function flood(cost, goals) {
  const d=new Uint16Array(2500).fill(65535), q=[]
  function put(i,n){
    if(!cost[i] || n>=d[i])return
    d[i]=n
    ;(q[n]||(q[n]=[])).push(i)
  }
  for(const i of goals)put(i,0)
  for(let n=0;n<q.length;n++)if(q[n])for(const i of q[n]){
    if(d[i]!==n)continue
    const x=i%50,y=(i/50)|0
    for(let a=Math.max(0,y-1);a<=Math.min(49,y+1);a++)
      for(let b=Math.max(0,x-1);b<=Math.min(49,x+1);b++)put(a*50+b,n+cost[i])
  }
  return d
}
const index=p=>p.x+50*p.y
const cache=new Map(), rooms=new Map()
let tick=-1
function steer(c,target,range,light){
  if(c.memory.role!=='c'||c.memory.field<2)return false
  if(tick!==Game.time){rooms.clear();tick=Game.time}
  const name=c.room.name
  let state=rooms.get(name)
  if(!state){
    const occupied=new Set(c.room.find(FIND_CREEPS).map(o=>index(o.pos)))
    state={occupied,claimed:new Set()}
    rooms.set(name,state)
  }
  const at=index(c.pos), m=c.memory
  m.stuck=m.lastCell===at&&m.lastRoom===name?(m.stuck||0)+1:0
  m.lastCell=at;m.lastRoom=name
  if(m.stuck>=2)return false
  const key=[name,index(target),range,+light].join(':')
  let f=cache.get(key)
  if(!f||Game.time-f.time>=250){
    const terrain=Game.map.getRoomTerrain(name), cost=new Uint8Array(2500), goals=[]
    for(let i=0;i<2500;i++){
      const x=i%50,y=i/50|0,t=terrain.get(x,y)
      if(t&1)continue
      if((!x||!y||x===49||y===49)&&i!==index(target))continue
      cost[i]=!light&&(t&2)?10:2
      if(Math.max(Math.abs(target.x-x),Math.abs(target.y-y))<=range)goals.push(i)
    }
    for(const s of c.room.find(FIND_STRUCTURES)){
      const k=index(s.pos)
      if(s.structureType===STRUCTURE_ROAD&&cost[k])cost[k]=1
      else if(OBSTACLE_OBJECT_TYPES.includes(s.structureType))cost[k]=0
    }
    for(const s of c.room.find(FIND_SOURCES))cost[index(s.pos)]=0
    if(c.room.controller)cost[index(c.room.controller.pos)]=0
    f={cost,d:flood(cost,goals),time:Game.time}
    if(cache.size>=48)cache.delete(cache.keys().next().value)
    cache.set(key,f)
  }
  let best=-1,score=65535
  for(let y=c.pos.y-1;y<=c.pos.y+1;y++)for(let x=c.pos.x-1;x<=c.pos.x+1;x++){
    const i=50*y+x
    if(!f.cost[i]||i===at||state.claimed.has(i)||f.d[i]>=f.d[at])continue
    const s=f.d[i]+f.cost[i]+(state.occupied.has(i)?6:0)
    if(s<score){score=s;best=i}
  }
  if(best<0)return false
  if(c.move(c.pos.getDirectionTo(best%50,best/50|0))!==OK)return false
  state.claimed.add(best)
  Memory.flowMoves=(Memory.flowMoves||0)+1
  return true
}
module.exports={flood,steer}

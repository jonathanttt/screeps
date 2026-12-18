// Player-relative gate lists run outward. For return journeys walk them in
// reverse, without relying on any particular direction or room naming scheme.
const P=require('plan')
function gates(field=2){
  return P.fieldGates?.[field] || P.gates
}
const edge=(x,y)=>x===0||x===49||y===0||y===49
function stepInside(c){
  const {x,y}=c.pos
  if(!edge(x,y))return false
  const dx=x===0?1:x===49?-1:0,dy=y===0?1:y===49?-1:0
  const room=c.room.name,terrain=Game.map.getRoomTerrain(room)
  for(const d of [0,1,-1]){
    const nx=x+dx+(dy?d:0), ny=y+dy+(dx?d:0)
    if(!edge(nx,ny)&&!(terrain.get(nx,ny)&TERRAIN_MASK_WALL)&&!c.room.lookForAt(LOOK_CREEPS,nx,ny).length){
      c.move(c.pos.getDirectionTo(nx,ny));return true
    }
  }
  c.move(c.pos.getDirectionTo(x+dx,y+dy))
  return true
}
function exit(c,dest,field){
  const outward=dest.roomName===P.rooms[1], room=c.room.name
  for(const route of [gates(field),gates(2),gates(3)]){
    if(!route)continue
    const g=route.find(g=>g[outward?0:3]===room)
    if(!g)continue
    const [x,y]=outward?g.slice(1,3):g.slice(4,6)
    // An adjacent return lane lets loaded trucks pass outbound workers.
    if(!outward){
      const terrain=Game.map.getRoomTerrain(room)
      for(const d of [1,-1]){
        const a=x+(y===0||y===49?d:0),b=y+(x===0||x===49?d:0)
        if(a>=0&&a<=49&&b>=0&&b<=49&&!(terrain.get(a,b)&TERRAIN_MASK_WALL))return new RoomPosition(a,b,room)
      }
    }
    return new RoomPosition(x,y,room)
  }
}
function go(c,dest,range=0,field=2){
  if(c.fatigue || stepInside(c))return
  let target=dest.pos||dest
  if(target.roomName!==c.room.name){
    const door=exit(c,target,field)
    if(!door)return c.moveTo(target,{range,reusePath:5})
    target=door; range=0
  }
  if(c.pos.inRangeTo(target,range))return
  const light=c.memory.scout || (c.memory.role==='c'&&!c.store[RESOURCE_ENERGY])
  return c.moveTo(target,{range,maxRooms:1,reusePath:4,plainCost:2,swampCost:light?2:10})
}
module.exports={go,gates}

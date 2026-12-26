'use strict'
// In a blocked outpost use the home gate as a persistent goal. Suppress
// normal cached paths even on the first tick just outside weapon range.
const range=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
function dangerCost(distance,reach) {
  const buffer=distance-reach
  return buffer<=0 ? 30 : buffer===1 ? 18 : buffer===2 ? 10 : buffer===3 ? 4 : 0
}
function withdraw(c,threats,order,matrix,home) {
  const room=c.room
  const exit=Object.entries(Game.map.describeExits(room.name)||{}).find(([,n])=>n===home)
  if(!exit || !threats.length || c.spawning || c.fatigue || !c.getActiveBodyparts(MOVE))return false
  const goals=room.find(Number(exit[0])).map(pos=>({pos,range:0}))
  if(!goals.length)return false
  const risk=matrix.clone(),terrain=room.getTerrain()
  for(const h of threats){
    const span=h.reach+3
    for(let x=Math.max(0,h.pos.x-span);x<=Math.min(49,h.pos.x+span);x++)
      for(let y=Math.max(0,h.pos.y-span);y<=Math.min(49,h.pos.y+span);y++){
        const value=risk.get(x,y)
        if(value===255 || terrain.get(x,y)===TERRAIN_MASK_WALL)continue
        const tax=dangerCost(range({x,y},h.pos),h.reach)
        risk.set(x,y,Math.min(254,(value||(terrain.get(x,y)===TERRAIN_MASK_SWAMP?10:2))+tax))
      }
  }
  const path=PathFinder.search(c.pos,goals,{maxRooms:1,maxOps:1400,plainCost:2,swampCost:10,
    roomCallback:r=>r===room.name?risk:false})
  if(path.incomplete||!path.path.length)return false
  const next=path.path[0]
  const near=threats.slice().sort((a,b)=>range(a.pos,c.pos)-range(b.pos,c.pos))[0]
  const current=range(c.pos,near.pos)
  c.cancelOrder('move')
  delete c.memory._move
  order.order='flee'
  order.reason='home-gate'
  order.target=near.id
  order.range=current
  order.reach=near.reach
  order.impact=Math.max(0,current-near.reach)
  order.cargo=c.store.energy||0
  order.action=path.path.length===1?'cross':'escape'
  order.result=c.move(c.pos.getDirectionTo(next))
  order.step=[next.x,next.y]
  if(order.result===OK)matrix.set(next.x,next.y,255)
  return true
}
module.exports={withdraw,dangerCost}

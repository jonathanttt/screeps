'use strict'
// On the home edge, one free inward step can keep the load from crossing
// back immediately. Defer to ordinary navigation in combat or narrow terrain.
let when=-1
const taken=new Set()
function enter(c,sp,obstacle){
  const {x,y}=c.pos,room=c.room
  if(c.memory.role!=='rc'||!c.memory.returning||!c.store[RESOURCE_ENERGY]||c.fatigue||
      room.name!==sp.room.name||(x&&x!==49&&y&&y!==49)||c.pos.isNearTo(sp))return false
  if(room.find(FIND_HOSTILE_CREEPS).some(e=>e.getActiveBodyparts(ATTACK)||e.getActiveBodyparts(RANGED_ATTACK)))return false
  if(when!==Game.time){taken.clear();when=Game.time}
  const land=room.getTerrain()
  const choices=[]
  for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
    if(i<1||j<1||i>48||j>48||taken.has(50*j+i))continue
    const t=land.get(i,j)
    if(t&TERRAIN_MASK_WALL||room.lookForAt(LOOK_CREEPS,i,j).length)continue
    const structures=room.lookForAt(LOOK_STRUCTURES,i,j)
    if(structures.some(obstacle))continue
    const road=structures.some(o=>o.structureType===STRUCTURE_ROAD)
    const fee=road?1:(t&TERRAIN_MASK_SWAMP?10:2)
    // Exclude pockets which can only exit back over this border.
    let depth=0
    for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++)
      if(u>1&&u<48&&v>1&&v<48&&!(land.get(u,v)&TERRAIN_MASK_WALL))depth++
    if(!depth)continue
    const dist=Math.min(sp.pos.getRangeTo(i,j),room.controller.pos.getRangeTo(i,j))
    choices.push({i,j,value:fee+2*dist-depth*.2})
  }
  const dest=choices.sort((a,b)=>a.value-b.value)[0]
  if(!dest||c.move(c.pos.getDirectionTo(dest.i,dest.j))!==OK)return false
  taken.add(dest.j*50+dest.i)
  delete c.memory._move
  c.memory.steppedAt=Game.time
  return true
}
module.exports=enter

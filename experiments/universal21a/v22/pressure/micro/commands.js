'use strict'
// Economic and tower intents are issued first. Override only a dangerous
// movement, never an in-range transfer, harvest, repair or controller order.
const d = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
function screen(sp,attackers,shots) {
  if (!attackers.length || sp.room.controller.level < 6 ||
      shots.filter(s=>s.code===0).length < 2 || attackers.length>2) return false
  const critical = [sp,sp.room.controller,sp.room.storage].filter(Boolean)
  return attackers.every(h=>critical.every(b=>d(h.pos,b.pos)>6))
}
function map(room) {
  const matrix=new PathFinder.CostMatrix()
  for(const s of room.find(FIND_STRUCTURES)) {
    if(s.structureType===STRUCTURE_ROAD)matrix.set(s.pos.x,s.pos.y,1)
    else if(OBSTACLE_OBJECT_TYPES.includes(s.structureType)||
      (s.structureType===STRUCTURE_RAMPART&&!s.my&&!s.isPublic))matrix.set(s.pos.x,s.pos.y,255)
  }
  for(const o of room.find(FIND_CREEPS).concat(room.find(FIND_SOURCES),room.controller||[]))
    matrix.set(o.pos.x,o.pos.y,255)
  return matrix
}
function dodge(c,order,matrix,home) {
  const dangers=order.dangers?.length ? order.dangers : [{x:order.x,y:order.y,radius:(order.reach||3)+4}]
  const goals=dangers.map(h=>({pos:new RoomPosition(h.x,h.y,c.room.name),range:h.radius}))
  // An empty miner or loaded truck can leave by its own home exit. Never
  // blindly flee into another player's room, or across a blocked exit.
  const edge = c.room.name===home ? null : Object.entries(Game.map.describeExits(c.room.name)||{}).find(([,name])=>name===home)?.[0]
  const safeEdge=(x,y)=>edge&&((edge==1&&y===0)||(edge==3&&x===49)||(edge==5&&y===49)||(edge==7&&x===0))
  const safe = p=>Math.min(...goals.map(g=>d(p,g.pos)-g.range))
  const cost = pos=>{
    const x=pos.x,y=pos.y
    if(x<0||y<0||x>49||y>49||matrix.get(x,y)===255)return Infinity
    if((!x||!y||x===49||y===49)&&!safeEdge(x,y))return Infinity
    const terrain=c.room.getTerrain().get(x,y)
    if(terrain===TERRAIN_MASK_WALL)return Infinity
    return (matrix.get(x,y)|| (terrain===TERRAIN_MASK_SWAMP?10:2))
  }
  const path=PathFinder.search(c.pos,goals,{maxRooms:1,maxOps:450,flee:true,
    roomCallback:r=>r===c.room.name?matrix:false,plainCost:2,swampCost:10})
  const next = path.path[0]
  let best, value=-Infinity
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const p={x:c.pos.x+dx,y:c.pos.y+dy}
    const price=cost(p)
    if(!Number.isFinite(price)||safe(p)<safe(c.pos))continue
    const bonus=safeEdge(p.x,p.y)?5:0
    const score=10*safe(p)-price+bonus+(next&&d(p,next)===0?4:0)
    if(score>value){best=p;value=score}
  }
  if(!best){order.action='stay';return}
  const code=c.move(c.pos.getDirectionTo(best.x,best.y))
  if(code===OK)matrix.set(best.x,best.y,255)
  order.action=safeEdge(best.x,best.y)?'cross':'escape'
  order.result=code
  order.step=[best.x,best.y]
}
function finish(sp,defense,war) {
  const units=Object.values(Game.creeps).filter(c=>c.my)
  const memory=Memory.tacticalHistory || (Memory.tacticalHistory={})
  memory.shots=defense.status.shots
  memory.allies=Memory.v13eDefense?.allies||[]
  const {byName}=require('tactics').plan(units,Game.rooms,memory)
  Memory.unitOrders=byName
  const grids={}
  const priority=c=>Number(byName[c.name]?.cargo||0)+Math.max(0,c.hitsMax-c.hits)
  for(const c of units.sort((a,b)=>priority(b)-priority(a))){
    const order=byName[c.name]
    if(!order||c.spawning)continue
    if(order.order==='work'){
      if(war.pause) order.action='evacuate'
      else if(war.phase==='screen') order.action='screen'
      continue
    }
    if(order.order==='fight'){
      const enemy=Game.getObjectById(order.target)
      if(enemy&&!enemy.my&&d(c.pos,enemy.pos)<=3&&c.getActiveBodyparts(RANGED_ATTACK)) {
        order.result=c.rangedAttack(enemy)
        order.action='fight'
      }
      if(enemy&&!enemy.my&&d(c.pos,enemy.pos)<=1&&c.getActiveBodyparts(ATTACK)){
        order.melee=c.attack(enemy)
        order.action='fight'
      }
      continue
    }
    c.cancelOrder('move')
    delete c.memory._move
    if(order.order==='hold'||c.fatigue||!c.getActiveBodyparts(MOVE)){
      order.action=c.fatigue?'tired':'stay'
      continue
    }
    const grid=grids[c.room.name]||(grids[c.room.name]=map(c.room))
    dodge(c,order,grid,sp.room.name)
  }
}
module.exports={finish,screen}

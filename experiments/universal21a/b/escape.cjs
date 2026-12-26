'use strict'
const assert=require('node:assert/strict')
// Match the emergency homeward exit, rather than the normal mining post.
// Opponent has a conservative, obstacle-free lower bound of one step/tick.
function forecast(c,home,foe,last,fatigue,enemyDelay){
  const room=c.room,dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const moves=c.getActiveBodyparts(MOVE)
  const weight=c.body.filter(p=>p.type!==MOVE&&p.type!==CARRY).length+
    Math.ceil(c.store.getUsedCapacity()/CARRY_CAPACITY)
  const approaching=p=>!!last && dist(p,last)>dist(p,foe.pos)
  const blocked={cutoff:approaching(c.pos),retreatEta:null,steps:null,margin:null}
  if(!moves || typeof PathFinder==='undefined')return blocked
  const side=Object.keys(Game.map.describeExits(room.name)||{}).find(k=>Game.map.describeExits(room.name)[k]===home.name)
  if(!side)return blocked
  const exit=c.pos.findClosestByPath(Number(side),{maxRooms:1,ignoreCreeps:true,algorithm:'dijkstra'})
  if(!exit)return blocked
  const matrix=new PathFinder.CostMatrix(),roads=new Set(),terrain=room.getTerrain()
  for(let i=0;i<50;i++){
    matrix.set(i,0,255);matrix.set(i,49,255);matrix.set(0,i,255);matrix.set(49,i,255)
  }
  for(const s of room.find(FIND_STRUCTURES)){
    const {x,y}=s.pos
    if(s.structureType===STRUCTURE_ROAD){roads.add(x+y*50);matrix.set(x,y,1)}
    else if(OBSTACLE_OBJECT_TYPES.includes(s.structureType))matrix.set(x,y,255)
  }
  for(const o of room.find(FIND_SOURCES).concat(room.controller))matrix.set(o.pos.x,o.pos.y,255)
  matrix.set(exit.x,exit.y,1)
  const route=PathFinder.search(c.pos,{pos:exit,range:0},{maxRooms:1,maxOps:2400,
    plainCost:2,swampCost:c.memory.role==='rc'&&!c.store[RESOURCE_ENERGY]?2:10,roomCallback:()=>matrix})
  if(route.incomplete)return blocked
  let time=fatigue,margin=Infinity,cutoff=false,cutAt=null
  // Last vulnerable tick at each square, including time waiting for fatigue
  // to clear. A detour, a blocked handoff or one tick of stale intent costs
  // more for a loaded two-WORK miner than an empty hauler.
  const pad=3+2*Math.ceil(weight/moves)
  let prev=c.pos
  for(const p of route.path){
    const gap=dist(prev,foe.pos)
    const enemyEta=gap<=1?0:gap-1+enemyDelay
    const slack=enemyEta-time
    if(slack<margin){margin=slack;cutAt=[prev.x,prev.y]}
    if(slack<=pad && (approaching(c.pos)||approaching(prev)))cutoff=true
    const cost=roads.has(p.x+p.y*50)?1:(terrain.get(p.x,p.y)&TERRAIN_MASK_SWAMP)?10:2
    const duration=Math.max(1,Math.ceil(weight*cost/(2*moves)))
    time+=dist(p,exit)===0?1:duration
    prev=p
  }
  return {cutoff,retreatEta:time,steps:route.path.length,margin:Number.isFinite(margin)?margin:null,
    cutAt,pad,weight,moves}
}
function install(modules){
  let code=modules.intercept
  function edit(from,to){
    assert.equal(code.split(from).length,2,'H hook drift: '+from)
    code=code.replace(from,()=>to)
  }
  edit('  function watch(home,out,crew) {',forecast.toString()+'\n  function watch(home,out,crew) {')
  edit('      const near=dist<=3',`      // Crossing the border forces a step inward. A forced step alone
      // is not a chase. Keep E's immediate-distance protection.
      const prior=fresh && last.pos.x>0 && last.pos.x<49 && last.pos.y>0 && last.pos.y<49 ? last.pos : null
      const escape=forecast(c,home,foe,prior,fatigue,enemyDelay)
      if(escape.cutoff)cut=true
      const near=dist<=3`)
  edit('candidates.push({state,range:dist','candidates.push({...escape,state:escape.cutoff?\'route\':state,range:dist')
  modules.intercept=code
  return modules
}
module.exports={install,forecast}

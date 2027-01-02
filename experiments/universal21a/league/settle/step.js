'use strict'
// First capacity step: spend 3,000 to unlock two 3 WORK drills. At best,
// two extra WORK produce four energy per tick. Budget the next miner
// replacement and the extra carriers before placing a single site.
function estimate(ticks,quality){
  const setup=3000
  const staff=2*100+2*300
  return {setup,staff,net:Math.floor(4*ticks*quality)-setup-staff}
}
function invest(room,spawn,ready,state){
  if(room.energyCapacityAvailable>=350||room.controller.level<2)return
  const site=room.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_EXTENSION)
  if(site)return site
  if(Game.time%10||ready.filter(x=>x.memory.job==='truck').length<4||ready.filter(x=>x.memory.job==='use').length<2||
     ready.filter(x=>x.memory.job==='drill').length<2)return
  const forecast=estimate(1300,.8)
  if(forecast.net<=0)return
  const terrain=room.getTerrain()
  for(const [dx,dy] of [[2,0],[-2,0],[0,-2],[0,2],[2,2],[-2,2],[2,-2],[-2,-2]]){
    const x=spawn.pos.x+dx,y=spawn.pos.y+dy
    if(x<=1||x>=48||y<=1||y>=48||terrain.get(x,y)&TERRAIN_MASK_WALL)continue
    if(room.lookForAt(LOOK_STRUCTURES,x,y).length)continue
    if(room.createConstructionSite(x,y,STRUCTURE_EXTENSION)===OK){
      state.invest={at:Game.time,forecast,x,y}
      return
    }
  }
}
function request(base,crew,lines,cap){
  const next=base(crew,lines)
  if(cap<350)return next
  if(next){
    if(next.job==='drill')next.body=[WORK,WORK,WORK,MOVE]
    return next
  }
  for(const slot of [6,7]){
    if(!crew.some(c=>c.memory.job==='truck'&&c.memory.slot===slot&&(c.spawning||c.ticksToLive>75)))
      return {job:'truck',slot,body:[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE]}
  }
}
module.exports={request,invest,estimate}

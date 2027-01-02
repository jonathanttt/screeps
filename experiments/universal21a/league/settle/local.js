'use strict'
// A bare Spawn can pay 300. Keep one drill on each single-tile source,
// refill the new Spawn first and hand the surplus to fixed upgraders.
function request(crew,lines){
  const live=crew.filter(c=>c.spawning||c.ticksToLive>75)
  const missing=(job,k)=>!live.some(c=>c.memory.job===job&&c.memory.slot===k)
  const drill=[WORK,WORK,MOVE],truck=[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE],use=[WORK,WORK,CARRY,MOVE]
  // The first couriers can use stock left on the ground by the expedition.
  for(const k of [0,1]){
    if(missing('truck',k))return {job:'truck',slot:k,body:truck}
    if(!lines[k].visiting&&missing('drill',k))return {job:'drill',slot:k,body:drill}
  }
  for(let k=0;k<4;k++){
    if(missing('use',k))return {job:'use',slot:k,body:use}
    if(missing('truck',k+2))return {job:'truck',slot:k+2,body:truck}
  }
}
function run(plan,spawn){
  const r=spawn.room,ctrl=r.controller
  if(!ctrl.my||r.find(FIND_HOSTILE_CREEPS).length)return
  const crew=r.find(FIND_MY_CREEPS).filter(c=>c.memory.colony===r.name&&c.memory.job)
  const miners=r.find(FIND_MY_CREEPS).filter(c=>c.memory.colony===r.name&&c.memory.settler&&c.memory.drilling)
  const lines=r.find(FIND_SOURCES).sort((a,b)=>spawn.pos.getRangeTo(a)-spawn.pos.getRangeTo(b)||a.id.localeCompare(b.id))
    .map(src=>({src,visiting:miners.some(c=>c.memory.deposit===src.id&&c.ticksToLive>60)}))
  if(lines.length!==2)return
  const state=Memory.town||={since:Game.time}
  const piles=r.find(FIND_DROPPED_RESOURCES).filter(o=>o.resourceType===RESOURCE_ENERGY)
  const ready=crew.filter(c=>!c.spawning)
  const need=request(crew,lines)
  if(!spawn.spawning&&need&&r.energyAvailable>=300){
    const {body,...mem}=need
    state.status=spawn.spawnCreep(body,'town-'+Game.time,{memory:{...mem,colony:r.name}})
  }
  const walk=(c,t,range)=>{if(!c.fatigue)c.moveTo(t,{range,reusePath:9,maxRooms:1})}
  const clients=ready.filter(c=>c.memory.job==='use')
  let space=spawn.store.getFreeCapacity(RESOURCE_ENERGY)
  const demand=new Map(clients.map(c=>[c,c.store.getFreeCapacity(RESOURCE_ENERGY)]))
  for(const c of ready){
    const m=c.memory,line=lines[m.slot%2],src=line.src
    if(m.job==='drill'){
      if(!c.pos.isNearTo(src))walk(c,src,1)
      else if(src.energy)c.harvest(src)
      continue
    }
    if(m.job==='use'){
      if(!c.pos.inRangeTo(ctrl,3))walk(c,ctrl,3)
      else if(c.store.energy)c.upgradeController(ctrl)
      const pile=piles.find(p=>c.pos.isNearTo(p)&&p.pos.inRangeTo(ctrl,3))
      if(pile&&c.store.getFreeCapacity(RESOURCE_ENERGY))c.pickup(pile)
      continue
    }
    if(!c.store.energy)m.returning=false
    else if(!c.store.getFreeCapacity(RESOURCE_ENERGY)||c.store.energy>=100)m.returning=true
    if(!m.returning){
      const pile=piles.filter(p=>p.pos.isNearTo(src)).sort((a,b)=>b.amount-a.amount)[0]
      if(!pile){if(c.store.energy)m.returning=true;else walk(c,src,2)}
      else if(c.pos.isNearTo(pile))c.pickup(pile)
      else walk(c,pile,1)
    }else if(space>0&&need){
      if(!c.pos.isNearTo(spawn))walk(c,spawn,1)
      else if(c.transfer(spawn,RESOURCE_ENERGY)===OK)space-=c.store.energy
    }else if(clients.length){
      const want=clients.filter(t=>demand.get(t)>0).sort((a,b)=>c.pos.getRangeTo(a)-c.pos.getRangeTo(b)||demand.get(b)-demand.get(a))[0]
      if(!want){walk(c,ctrl,4);continue}
      if(!c.pos.isNearTo(want))walk(c,want,1)
      else if(c.transfer(want,RESOURCE_ENERGY)===OK)demand.set(want,0)
    }else walk(c,spawn,2)
  }
}
module.exports={request,run}

// Physical implementation of the optimizer's winning fixed-role economy.
// No free container: unused deliveries are dropped by the spawn, up to 2,000.
'use strict'
const jobs = [
  ['miner', 8, [WORK, WORK, MOVE]],
  ['carrier', 4, [CARRY, CARRY, MOVE, MOVE]],
  ['upgrader', 16, [WORK, WORK, CARRY, MOVE]]
]
function walk(c, position, range) {
  if (!c.fatigue && !c.pos.inRangeTo(position, range)) {
    c.moveTo(position, {range, reusePath:2, maxRooms:1, ignoreCreeps:false, plainCost:1})
  }
}
module.exports.loop = function(){
  const spawn=Game.spawns.Spawn1, room=spawn.room
  const all=Object.values(Game.creeps)
  const src=room.find(FIND_SOURCES).sort((a,b)=>a.pos.x-b.pos.x)
  const units=role=>all.filter(c=>c.memory.role===role)
  if (!spawn.spawning) {
    let best, ratio=1
    for (const job of jobs) {
      const fill=units(job[0]).length/job[1]
      if (fill<ratio) { best=job;ratio=fill }
    }
    if (best) {
      const [role,,body]=best
      const route=role==='miner' ? Number(units(role).filter(c=>c.memory.route===0).length>=4) : null
      spawn.spawnCreep(body,role[0]+(route===null?'':route)+'-'+Game.time,{memory:{role,route}})
    }
  }
  for (const k in Memory.creeps) if(!Game.creeps[k])delete Memory.creeps[k]
  const piles=room.find(FIND_DROPPED_RESOURCES,{filter:p=>p.resourceType===RESOURCE_ENERGY})
  const bins=piles.filter(p=>spawn.pos.inRangeTo(p,1))
  const mines=src.map(s=>piles.filter(p=>s.pos.inRangeTo(p,1)))
  const stocks=mines.map(pp=>pp.reduce((n,p)=>n+p.amount,0))
  const free={}
  for(const p of piles)free[p.id]=p.amount
  let space=2000-bins.reduce((n,p)=>n+p.amount,0), need=spawn.store.getFreeCapacity(RESOURCE_ENERGY)
  for (const m of units('miner')) {
    if(m.spawning)continue
    const s=src[m.memory.route]
    if(m.pos.isNearTo(s))m.harvest(s)
    else walk(m,s.pos,1)
  }
  // Preserve a pickup reservation while going to a pile, then return with that load.
  const haulers=units('carrier').filter(c=>!c.spawning)
  for(const c of haulers) {
    const p=Game.getObjectById(c.memory.target)
    if(c.store.energy || !p)delete c.memory.target
    else {
      free[p.id]-=100
      stocks[c.memory.route]-=100
    }
  }
  for(const c of haulers) {
    if(c.store.energy) {
      if(!c.pos.isNearTo(spawn)){walk(c,spawn.pos,1);continue}
      if(need>0){
        const amount=Math.min(need,c.store.energy)
        if(c.transfer(spawn,RESOURCE_ENERGY,amount)===OK)need-=amount
      } else if(space>0){
        const amount=Math.min(c.store.energy,space)
        if(c.drop(RESOURCE_ENERGY,amount)===OK)space-=amount
      }
      continue
    }
    let p=Game.getObjectById(c.memory.target)
    if(!p) {
      let score=0
      for(let i=0;i<2;i++){
        const value=Math.min(100,stocks[i])/(i?9:7)
        if(value<=score)continue
        const best=mines[i].filter(t=>free[t.id]>0).sort((a,b)=>free[b.id]-free[a.id])[0]
        if(best){p=best;c.memory.route=i;score=value}
      }
      if(!p)continue
      stocks[c.memory.route]-=100
      free[p.id]-=100
      c.memory.target=p.id
    }
    if(c.pos.isNearTo(p)){c.pickup(p);delete c.memory.target}
    else walk(c,p.pos,1)
  }
  const workers=units('upgrader').filter(c=>!c.spawning)
  workers.sort((a,b)=>a.pos.getRangeTo(spawn)-b.pos.getRangeTo(spawn))
  for(const u of workers){
    if(u.store.energy){
      if(u.pos.inRangeTo(room.controller,3))u.upgradeController(room.controller)
      else walk(u,room.controller.pos,3)
      continue
    }
    const p=bins.filter(p=>free[p.id]>0).sort((a,b)=>u.pos.getRangeTo(a)-u.pos.getRangeTo(b)||free[b.id]-free[a.id])[0]
    if(p){
      free[p.id]-=50
      if(u.pos.isNearTo(p))u.pickup(p)
      else walk(u,p.pos,1)
    } else walk(u,spawn.pos,3)
  }
}

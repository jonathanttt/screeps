// Physical port of pred500 (RCL3 browser estimate T5134); identical decision rules for both candidates.
'use strict'
const jobs = [
  ['harvester', 3, [WORK, CARRY, CARRY, MOVE]],
  ['miner', 5, [WORK, WORK, MOVE]],
  ['carrier', 2, [CARRY, CARRY, MOVE, MOVE]],
  ['upgrader', 15, [WORK, WORK, CARRY, MOVE]]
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
      const route=role==='miner' ? Number(units(role).filter(c=>c.memory.route===0).length>=2) : null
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
      free[p.id]-=c.store.getCapacity(RESOURCE_ENERGY)
      stocks[c.memory.route]-=c.store.getCapacity(RESOURCE_ENERGY)
    }
  }
  function deliver(c) {
    if(!c.pos.isNearTo(spawn)){walk(c,spawn.pos,1);return}
    if(need>0){
      const amount=Math.min(need,c.store.energy)
      if(c.transfer(spawn,RESOURCE_ENERGY,amount)===OK)need-=amount
    } else if(space>0){
      const amount=Math.min(c.store.energy,space)
      if(c.drop(RESOURCE_ENERGY,amount)===OK)space-=amount
    }
  }
  // Harvesters are assigned exclusively to the near source. They pick up a
  // full remaining load from one pile if available, otherwise harvest.
  const near=src[0]
  let stations=8-units('miner').filter(c=>!c.spawning && c.pos.isNearTo(near)).length
  for(const h of units('harvester')){
    if(h.spawning)continue
    const remaining=h.store.getFreeCapacity(RESOURCE_ENERGY)
    if(!h.store.energy)h.memory.returning=false
    if(!remaining || (h.store.energy && !near.energy))h.memory.returning=true
    if(h.memory.returning){deliver(h);continue}
    const p=mines[0].filter(t=>free[t.id]>0).sort((a,b)=>free[b.id]-free[a.id])[0]
    if(p&&(p.amount>=remaining||!stations||!near.energy)){
      if(h.pos.isNearTo(p)){
        if(h.pickup(p)===OK) {
          const amount=Math.min(remaining,p.amount)
          free[p.id]-=amount
          stocks[0]-=amount
        }
      }else walk(h,p.pos,1)
    }else if(h.pos.isNearTo(near)){
      if(stations>0){stations--;h.harvest(near)}
    }else walk(h,near.pos,1)
  }
  for(const c of haulers) {
    if(c.store.energy){deliver(c);continue}
    let p=Game.getObjectById(c.memory.target)
    if(!p) {
      let score=0
      for(let i=0;i<2;i++){
        const value=Math.min(c.store.getCapacity(RESOURCE_ENERGY),stocks[i])/(i?9:7)
        if(value<=score)continue
        const best=mines[i].filter(t=>free[t.id]>0).sort((a,b)=>free[b.id]-free[a.id])[0]
        if(best){p=best;c.memory.route=i;score=value}
      }
      if(!p)continue
      stocks[c.memory.route]-=c.store.getCapacity(RESOURCE_ENERGY)
      free[p.id]-=c.store.getCapacity(RESOURCE_ENERGY)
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
      free[p.id]-=u.store.getCapacity(RESOURCE_ENERGY)
      if(u.pos.isNearTo(p))u.pickup(p)
      else walk(u,p.pos,1)
    } else walk(u,spawn.pos,3)
  }
}

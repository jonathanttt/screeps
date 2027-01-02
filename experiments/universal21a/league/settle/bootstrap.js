'use strict'
// A civilian expedition. Only the parent creates or replaces these units.
// Each source in E53N16 has just one accessible tile. Park a miner there
// and collect its overflow from an adjacent tile instead of queuing on it.
function walk(c, pos, range) {
  if (c.fatigue) return
  return c.moveTo(pos, {range, reusePath:6, maxOps:5000,
    maxRooms:c.room.name===pos.roomName?1:2,
    costCallback(name) {
      if (name!==c.room.name && name!==pos.roomName) return false
    }})
}
function danger(r) {
  return r.find(FIND_HOSTILE_CREEPS).some(c=>c.getActiveBodyparts(ATTACK)||c.getActiveBodyparts(RANGED_ATTACK)) ||
    r.find(FIND_HOSTILE_STRUCTURES).some(s=>s.structureType===STRUCTURE_TOWER)
}
function run(plan) {
  const {home,room:name,x,y}=plan
  const origin=Game.rooms[home], r=Game.rooms[name]
  if(!origin?.controller?.my||name===home)return
  const base=origin.controller, us=base.owner.username
  const team=Object.values(Game.creeps).filter(c=>c.my&&!c.spawning&&c.memory.colony===name&&
    ['claim','pioneer'].includes(c.memory.settler)).sort((a,b)=>a.name.localeCompare(b.name))
  const state=Memory.settle||={}
  const s=state[name]||={start:Game.time}
  const ctrl=r?.controller
  const owned=Object.values(Game.rooms).filter(room=>room.controller?.my).length
  const retreat=reason=>{
    s.phase=reason
    for(const c of team)if(c.room.name!==home||edge(c.pos))walk(c,base.pos,3)
    return s
  }
  if(r&&(!ctrl||ctrl.owner&&!ctrl.my||ctrl.reservation&&ctrl.reservation.username!==us))
    return retreat('foreign')
  if(!ctrl?.my&&Game.gcl.level<=owned)return retreat('gcl')
  if(r&&danger(r))s.avoid=Game.time+75
  if(s.avoid>Game.time)return retreat('unsafe')
  const anchor=new RoomPosition(x,y,name)
  const pioneers=team.filter(c=>c.memory.settler==='pioneer')
  const claimant=team.find(c=>c.memory.settler==='claim')
  for(const c of team){
    if(c.memory.settler==='claim'&&(ctrl?.my||claimant!==c)){
      if(edge(c.pos))walk(c,base.pos,3)
      continue
    }
    if(c.room.name!==name||edge(c.pos))walk(c,c===claimant&&ctrl?ctrl.pos:anchor,1)
  }
  if(!r){s.phase='travel';return s}
  if(!ctrl.my){
    s.phase='claim'
    if(claimant?.room.name===name&&!edge(claimant.pos)){
      if(!claimant.pos.isNearTo(ctrl))walk(claimant,ctrl.pos,1)
      else {
        s.claimCode=claimant.claimController(ctrl)
        if(s.claimCode===ERR_GCL_NOT_ENOUGH)return retreat('gcl')
      }
    }
    return s
  }
  s.claimed??=Game.time
  const spawn=r.find(FIND_MY_SPAWNS)[0]
  const site=r.find(FIND_MY_CONSTRUCTION_SITES).find(o=>o.structureType===STRUCTURE_SPAWN)
  if(!spawn&&!site)s.siteCode=r.createConstructionSite(x,y,STRUCTURE_SPAWN)
  if(spawn)s.built??=Game.time
  s.phase=spawn?'upgrade':'build'
  s.progress=site?.progress||0
  const active=pioneers.filter(c=>c.room.name===name&&!edge(c.pos))
  const mines=r.find(FIND_SOURCES).sort((a,b)=>anchor.getRangeTo(a)-anchor.getRangeTo(b)||a.id.localeCompare(b.id))
  if(!mines.length)return s
  const lines=mines.map(src=>({src,users:[],drops:[],miner:null}))
  const priority=c=>c.memory.pioneerJob==='drill'?0:c.memory.pioneerJob==='build'?2:1
  active.sort((a,b)=>priority(a)-priority(b)||Number(!!b.memory.drilling)-Number(!!a.memory.drilling))
  const count=Math.min(lines.length,Math.max(active.filter(c=>priority(c)===0).length,active.length-1))
  for(const c of active){
    const dig=priority(c)!==2&&active.indexOf(c)<count
    const viable=lines.filter(l=>!dig||!l.miner)
    const line=viable.find(l=>c.memory.deposit===l.src.id)||
      viable.sort((a,b)=>a.users.length-b.users.length||c.pos.getRangeTo(a.src)-c.pos.getRangeTo(b.src))[0]
    c.memory.deposit=line.src.id
    c.memory.drilling=dig
    line.users.push(c)
    if(dig)line.miner=c
  }
  const drops=r.find(FIND_DROPPED_RESOURCES).filter(d=>d.resourceType===RESOURCE_ENERGY)
  for(const l of lines)l.drops=drops.filter(o=>o.pos.isNearTo(l.src)).sort((a,b)=>b.amount-a.amount)
  const workers=active.filter(c=>!c.memory.drilling)
  if(!workers.some(c=>c.name===s.keeper))s.keeper=workers[0]?.name
  const ttl=ctrl.ticksToDowngrade
  const urgent=ttl!=null&&ttl<Math.min(1800,CONTROLLER_DOWNGRADE[ctrl.level]*0.65)
  for(const l of lines){
    const c=l.miner
    if(!c)continue
    if(c.pos.isNearTo(l.src)){
      if(l.src.energy)c.harvest(l.src)
      const receiver=l.users.find(t=>t!==c&&!t.memory.delivery&&c.pos.isNearTo(t)&&t.store.getFreeCapacity(RESOURCE_ENERGY)>0)
      if(receiver&&c.store.energy&&!l.drops.length)c.transfer(receiver,RESOURCE_ENERGY)
    }else walk(c,l.src.pos,1)
  }
  for(const c of workers){
    const m=c.memory
    if(!c.store.energy)m.delivery=false
    if(!c.store.getFreeCapacity(RESOURCE_ENERGY))m.delivery=true
    const keeper=urgent&&c.name===s.keeper
    if(keeper&&c.store.energy)m.delivery=true
    if(m.delivery){
      const target=keeper||spawn||!site?ctrl:site
      if(!c.pos.inRangeTo(target,3))walk(c,target.pos,3)
      else if(target===ctrl)c.upgradeController(ctrl)
      else c.build(site)
      continue
    }
    let line=lines.find(l=>l.src.id===m.deposit)
    if(!line.miner&&!line.drops.length){
      const other=lines.find(l=>l.miner||l.drops.length)
      if(other)line=other
    }
    const pile=line.drops[0]
    if(pile){
      if(c.pos.isNearTo(pile))c.pickup(pile)
      else walk(c,pile.pos,1)
    }else if(line.miner){
      if(!c.pos.isNearTo(line.miner))walk(c,line.miner.pos,1)
    }else if(c.pos.isNearTo(line.src)){
      if(line.src.energy)c.harvest(line.src)
      else if(c.store.energy)m.delivery=true
    }else walk(c,line.src.pos,1)
  }
  return s
}
function edge(p){return p.x===0||p.y===0||p.x===49||p.y===49}
module.exports={run}

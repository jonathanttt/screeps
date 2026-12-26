'use strict'

// Protect the price of a 2-WORK miner. It can shuttle its own first load.
// Release the reserve to the recovery queue, never require a full bank.
const RESERVE = 300
const CLEAR_TICKS = 3
const edge = p => !p.x || !p.y || p.x === 49 || p.y === 49
const range = (a, b) => Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y))
const expansion = typeof require.resolve === 'function' ? require(require.resolve('./expansion')) : require('expansion')
const colony = typeof require.resolve === 'function' ? require(require.resolve('./colony')) : require('colony')

function allowed(from, to) {
  if (expansion.type(to) !== 'normal') return false
  if (!Game.map.getRoomStatus) return true
  try {
    const status = Game.map.getRoomStatus(to)?.status
    return status !== 'closed' && status === Game.map.getRoomStatus(from)?.status
  } catch (e) {
    if (e.message !== 'No runtime status data') throw e
    return true
  }
}

// Scouts may inspect unknown borders. Only evacuate the workforce into
// visible or recently scouted ordinary rooms, including neutral transit.
function exits(sp, enemies) {
  const room = sp.room, open = [], unexplored = []
  for (const [side, name] of Object.entries(Game.map.describeExits(room.name) || {})) {
    if (!allowed(room.name, name)) continue
    const next = Game.rooms[name], cache = Memory.v13e.outposts?.transit?.[name]
    const known = next || (cache && Game.time - cache.seen <= 150)
    if (next) {
      if (!expansion.passage(next, sp.owner.username).ok || next.find(FIND_HOSTILE_CREEPS).some(
        c => c.body?.some(p => p.hits && (p.type === ATTACK || p.type === RANGED_ATTACK)))) continue
    } else if (cache && !cache.safe) continue
    for (const pos of room.find(+side)) {
      if (enemies.some(h => range(pos, h.pos) <= 6)) continue
      ;(known ? open : unexplored).push({pos, range: 0})
    }
  }
  return { open, unexplored }
}

function obstacles(room, enemies) {
  const m = new PathFinder.CostMatrix()
  for (let i = 0; i < 50; i++) {
    m.set(0,i,255); m.set(49,i,255); m.set(i,0,255); m.set(i,49,255)
  }
  for (const c of room.find(FIND_CREEPS)) m.set(c.pos.x, c.pos.y, 8)
  for (const o of room.find(FIND_STRUCTURES)) {
    if (OBSTACLE_OBJECT_TYPES.includes(o.structureType) || o.structureType === STRUCTURE_PORTAL ||
      (o.structureType === STRUCTURE_RAMPART && !o.my && !o.isPublic)) m.set(o.pos.x,o.pos.y,255)
  }
  for (const s of room.find(FIND_SOURCES).concat(room.controller || [])) m.set(s.pos.x,s.pos.y,255)
  for (const {pos} of enemies) {
    for (let x = Math.max(1,pos.x-6); x <= Math.min(48,pos.x+6); x++)
      for (let y = Math.max(1,pos.y-6); y <= Math.min(48,pos.y+6); y++) {
        const d = range({x,y}, pos)
        m.set(x,y,Math.max(m.get(x,y), d ? (7-d)*8 : 255))
      }
  }
  return m
}

function step(c, matrix, goals, flee) {
  if (!goals.length || c.fatigue) return false
  const r = PathFinder.search(c.pos, goals, {
    maxRooms: 1, maxOps: 1400, plainCost: 2, swampCost: 10, flee,
    roomCallback: name => name === c.room.name ? matrix : false,
  })
  const to = r.path[0]
  if (!to || c.move(c.pos.getDirectionTo(to)) !== OK) return false
  matrix.set(to.x, to.y, 255)
  return true
}

function interior(c) {
  if (c.fatigue || c.pos.x > 2 && c.pos.y > 2 && c.pos.x < 47 && c.pos.y < 47) return
  c.moveTo(new RoomPosition(25,25,c.room.name), {range: 20, reusePath: 3, maxRooms: 1})
}

function retreat(sp, crew, defense, enemies, status) {
  const room = sp.room
  const local = crew.filter(c => c.room.name === room.name && !c.spawning)
  for (const c of crew) {
    if (c.room.name !== room.name && !c.spawning) interior(c)
  }
  if (!local.length) return
  const E = RESOURCE_ENERGY
  // Do not redeploy the whole workforce for a brief engagement with
  // two firing towers or when protection is about to be applied.
  const firing = defense.status.shots.filter(o => o.code === OK).length
  const shelter = enemies.length && firing < 2 && defense.status.safeModeCode !== OK
  const matrix = obstacles(room, enemies)
  const {open, unexplored} = shelter ? exits(sp,enemies) : {open:[],unexplored:[]}
  const flee = enemies.map(h => ({pos:h.pos,range:8}))
  const emergency = defense.refill.find(r => r.tower.store[E] < 100 &&
    !enemies.some(h => range(h.pos,r.tower.pos) <= 4))
  const tanker = emergency && local.filter(c => c.memory.role === 'c' && c.store[E] &&
    !enemies.some(h => range(h.pos,c.pos) <= 5)).sort((a,b) =>
      range(a.pos, emergency.tower.pos) - range(b.pos, emergency.tower.pos))[0]
  let missing = Math.max(0, RESERVE-room.energyAvailable)
  for (const c of local) {
    const m = c.memory
    delete m._move
    if (c === tanker) {
      const {tower, need} = emergency
      if (c.pos.isNearTo(tower)) status.transfer = c.transfer(tower,E,Math.min(need,c.store[E]))
      else step(c, matrix, [{pos:tower.pos,range:1}], false)
      continue
    }
    if (missing && c.store[E] && !m.remote && c.pos.isNearTo(sp)) {
      const n = Math.min(missing,c.store[E],sp.store.getFreeCapacity(E))
      if (n && c.transfer(sp,E,n) === OK) missing -= n
    }
    if (c.fatigue) continue
    const goals = m.role === 'scout' && unexplored.length ? unexplored : open
    // Keep blocked exits blocked. Opening just the candidate squares also
    // prevents a fleeing creep from crossing an unapproved border.
    if (goals.length) {
      const mask = matrix.clone()
      for (const {pos} of goals) mask.set(pos.x,pos.y,2)
      if (step(c,mask,goals,false)) {
        m.evacHome = room.name
        status.departing++
        continue
      }
    }
    if (flee.some(g => range(g.pos,c.pos) <= g.range) && step(c,matrix,flee,true)) status.fleeing++
  }
}

function recall(room, away, status) {
  for (const c of away) {
    status.returning++
    if (c.fatigue) continue
    const exit = Object.entries(Game.map.describeExits(c.room.name) || {}).find(([,n]) => n === room.name)
    if (!exit) continue
    const gate = c.pos.findClosestByPath(Number(exit[0]), {maxRooms:1, ignoreCreeps:true})
    if (gate) c.moveTo(gate,{range:0,reusePath:3,maxRooms:1})
  }
}

function recover(sp, plan, crew, status, waitReturn) {
  const civilians = crew.filter(c => !c.memory.remote && !c.memory.infra &&
    (c.room.name === sp.room.name || waitReturn && c.memory.evacHome === sp.room.name))
  const has = (role,part) => civilians.find(c => c.memory.role === role &&
    (c.spawning || c.ticksToLive > 20 && c.getActiveBodyparts(part) && c.getActiveBodyparts(MOVE)))
  const miner = has('m', WORK), truck = has('c', CARRY)
  const field = miner?.memory.field ?? truck?.memory.field ?? 0
  const i = plan.coords[0][field] ? field : 0
  if (miner && truck && !civilians.some(c => c.memory.role === 'm' && c.memory.field === truck.memory.field))
    truck.memory.field = i
  // A surviving high-output line can immediately supply a small upgrader.
  // A fresh shuttle miner and micro-hauler must scale up first.
  const income = miner && truck && !miner.spawning && !truck.spawning &&
    miner.getActiveBodyparts(WORK) >= 4 && truck.getActiveBodyparts(CARRY) >= 3
  const role = !miner ? 'm' : !truck ? 'c' : income && !has('u',WORK) ? 'u' : null
  if (!role) return false
  status.phase = 'restart'
  status.blockRemote = status.restart = true
  status.order = role
  const budget = sp.room.energyAvailable
  const body = role === 'c' ? (budget >= 300 ? [CARRY,CARRY,MOVE,MOVE] : [CARRY,MOVE]) :
    budget >= 300 ? [WORK,WORK,CARRY,MOVE] : [WORK,CARRY,MOVE]
  const cost = body.reduce((sum,p) => sum + BODYPART_COST[p],0)
  status.cost = cost
  if (!sp.spawning && budget >= cost) {
    const key = role + i + '-0'
    status.spawnCode = colony.spawn(sp,body,key+'-'+Game.time,{memory:{role,field:i,slot:0,key}})
  }
  return true
}

function run(sp, plan, crew, defense) {
  const room = sp?.room
  const status = {phase:'peace',pause:false,restart:false,blockRemote:false,bank:room?.energyAvailable || 0,
    reserve:0,evacuated:0,returning:0,departing:0,fleeing:0}
  if (!room?.controller?.my) return status
  const v = Memory.v13e
  const protectedNow = room.controller.safeMode > 0
  const attack = !protectedNow && defense.enabled && defense.status.threats > 0
  if (protectedNow) status.phase = 'protected'
  if (!v.war && !attack) return status
  const away = []
  for (const c of crew) {
    if (c.memory.evacHome !== room.name) continue
    if (c.room.name === room.name) delete c.memory.evacHome
    else away.push(c)
  }
  status.evacuated = away.length
  if (attack) {
    v.war = {last:Game.time}
    status.phase = 'evacuate'
    status.pause = status.blockRemote = true
    status.reserve = RESERVE
    retreat(sp, crew, defense, defense.attackers || room.find(FIND_HOSTILE_CREEPS), status)
    return status
  }
  const quiet = Game.time - v.war.last
  if (!protectedNow && quiet <= CLEAR_TICKS) {
    status.phase = 'clearance'
    status.pause = status.blockRemote = true
    status.reserve = RESERVE
    for (const c of crew) if (c.room.name !== room.name && !c.spawning) interior(c)
    return status
  }
  recall(room, away, status)
  if (!recover(sp, plan, crew, status, quiet <= 35)) {
    if (away.length && quiet <= 35) {
      status.phase = 'recall'
      status.blockRemote = status.restart = true
    }
    else if (!away.length) delete v.war
  }
  return status
}

module.exports = {run}


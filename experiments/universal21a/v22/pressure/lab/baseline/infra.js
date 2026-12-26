'use strict'
// Only observed movement counts as traffic. Keep the history in each
// player's Memory so reloading the JS sandbox does not change site selection.
const E = RESOURCE_ENERGY
const sustain = require('sustain')
const key = (p) => p.y * 50 + p.x
const span = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
function walk(c, pos, range = 0) {
  if (c.fatigue || c.pos.inRangeTo(pos, range)) return
  if (!range && c.pos.isNearTo(pos)) c.move(c.pos.getDirectionTo(pos))
  else
    c.moveTo(pos, { range, maxRooms: 1, reusePath: 4, ignoreCreeps: false, plainCost: 2, swampCost: 10 })
}
function traffic(state, crew, home) {
  const occupied = {}
  let stock = 0
  for (const c of crew) {
    if (c.spawning || c.room.name !== home) continue
    stock += c.store[E]
    const i = key(c.pos)
    occupied[c.name] = i
    if (c.memory.role !== 'c' || state.last[c.name] === i || state.last[c.name] == null) continue
    const weight = c.store[E] ? 2 : 1
    state.heat[i] = (state.heat[i] || 0) + weight
  }
  state.last = occupied
  // A moving average discounts abandoned routes, independent of map seed.
  if (++state.samples >= 250) {
    for (const i in state.heat) {
      state.heat[i] = Math.floor(state.heat[i] * 0.6)
      if (!state.heat[i]) delete state.heat[i]
    }
    state.samples = 0
  }
  return stock
}
function order(role, body) {
  return { body, name: role + '-' + Game.time, memory: { infra: true, role } }
}
// Prefer cheap, frequently visited tiles. Swamp paving costs five times as
// much but eliminates substantially more fatigue for each loaded trip.
function roadSite(state, room, sp, P, roads, busy) {
  let score = 0,
    point
  for (const id in state.heat) {
    const visits = state.heat[id],
      x = id % 50,
      y = Math.floor(id / 50)
    if (visits < 10 || x < 2 || y < 2 || x > 47 || y > 47 || busy.has(+id)) continue
    const p = new RoomPosition(x, y, room.name)
    if (span(p, room.controller.pos) <= 3) continue
    const swamp = P.terrain[0][id] === '2',
      cost = swamp ? 1500 : 300
    const adjacent = roads.some((r) => p.isNearTo(r))
    const value = (visits * (swamp ? 9 : 1) * (adjacent ? 1.8 : 1)) / (cost * (1 + span(sp.pos, p) / 9))
    if (value > score) {
      score = value
      point = p
    }
  }
  return point
}
// Test a proposed obstacle by connecting its remaining neighbours in the
// surrounding ring. Preserve bays, all mining seats and planned paths.
function structureSite(state, sp, home, P, busy, anchor) {
  const room = sp.room,
    map = P.terrain[0],
    blocked = new Set(busy)
  blocked.add(key(sp.pos))
  const keep = new Set(
    (P.routes || [])
      .flat()
      .filter((a) => !a[0] || a[0] === room.name)
      .map(([, x, y]) => 50 * y + x),
  )
  for (const f of home) {
    keep.add(key(f.bay))
    for (const p of f.posts) keep.add(key(p))
  }
  let winner,
    score = -Infinity
  const center = anchor || sp.pos
  for (let x = Math.max(2, center.x - 6); x <= Math.min(47, center.x + 6); x++)
    for (let y = Math.max(2, center.y - 6); y <= Math.min(47, center.y + 6); y++) {
      const p = new RoomPosition(x, y, room.name),
        i = key(p),
        d = span(p, sp.pos)
      if (map[i] === '1' || busy.has(i) || keep.has(i) || d < 2 || state.heat[i] >= 5) continue
      if (
        span(p, room.controller.pos) <= 3 ||
        home.some((f) => span(p, f.pos) < 2 || span(p, f.bay) < 2)
      )
        continue
      const ring = []
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          if (!a && !b) continue
          const k = i + a * 50 + b
          if (map[k] !== '1' && !blocked.has(k)) ring.push({ x: x + b, y: y + a })
        }
      if (ring.length < 4) continue
      const linked = [ring.pop()]
      for (const q of linked)
        for (let k = ring.length - 1; k >= 0; k--)
          if (span(q, ring[k]) === 1) linked.push(ring.splice(k, 1)[0])
      if (ring.length) continue
      const v = linked.length - (anchor ? 5 * span(p, anchor) + d / 3 : 4 * d) -
        (state.heat[i] || 0) - Number(map[i])
      if (v > score) {
        winner = p
        score = v
      }
    }
  return winner
}
function service(c, target, sp, state) {
  // Workers return to the spawn for a real withdraw. Prefer complete loads
  // but do not stall on partial deliveries during a replacement wave.
  if (!target) return
  if (!c.store[E]) {
    if (
      state.hold ||
      sp.room.energyAvailable < sp.room.energyCapacityAvailable ||
      state.paid === Game.time
    )
      return
    state.need = sp.store.getFreeCapacity(E)
    if (!c.pos.isNearTo(sp)) {
      walk(c, sp.pos, 1)
      return
    }
    const n = Math.min(c.store.getFreeCapacity(E), sp.store[E])
    if (
      (sp.room.energyAvailable >= sp.room.energyCapacityAvailable ||
        sp.room.energyCapacityAvailable < 700 ||
        sp.room.controller.level < 3) &&
      n >= Math.min(25, c.store.getCapacity(E)) &&
      c.withdraw(sp, E, n) === OK &&
      (state.paid = Game.time)
    )
      walk(c, target.pos, target.structureType === STRUCTURE_EXTENSION && !target.progressTotal ? 1 : 3)
    return
  }
  const filling = target.structureType === STRUCTURE_EXTENSION && !target.progressTotal
  const range = filling ? 1 : 3
  if (!c.pos.inRangeTo(target, range)) {
    walk(c, target.pos, range)
    return
  }
  if (filling) c.transfer(target, E, Math.min(c.store[E], target.store.getFreeCapacity(E)))
  else if (target.progressTotal) c.build(target)
  else c.repair(target)
  if (c.store[E] <= 10) walk(c, sp.pos, 1)
}
exports.run = function ({ sp, crew, P, home, local, defense }) {
  const room = sp.room,
    level = room.controller.level
  const state = Memory.v13e.infra || (Memory.v13e.infra = { last: {}, heat: {}, samples: 0 })
  state.need = 0
  const due = (c) => !c.spawning && c.ticksToLive <= 125
  state.hold =
    home.some(({ i }) => !crew.some((c) => c.memory.role === 'm' && c.memory.field === i && !due(c))) ||
    crew.filter((c) => c.memory.role === 'c' && !due(c)).length < 2
  const stock = traffic(state, crew, room.name) + sp.store[E]
  const own = local.filter((c) => c.memory.infra)
  const masons = own.filter((c) => c.memory.role === 'b'),
    paver = own.find((c) => c.memory.role === 'd')
  const structures = room.find(FIND_STRUCTURES)
  const extensions = structures.filter((o) => o.structureType === STRUCTURE_EXTENSION)
  const roads = structures.filter((o) => o.structureType === STRUCTURE_ROAD)
  const sites = room.find(FIND_MY_CONSTRUCTION_SITES)
  const road = sites.find((o) => o.structureType === STRUCTURE_ROAD)
  const ext = sites.find((o) => o.structureType === STRUCTURE_EXTENSION)
  const vaultSite = sites.find(o => o.structureType === STRUCTURE_STORAGE)
  const vault = sustain.storage(room)
  const capacity = level >= 3 ? 8 : level === 2 ? 5 : 0
  const economy = crew.filter((c) => !c.spawning).length
  const invest = level >= 2 && economy >= Math.min(6, home.length * 3 + 1)
  const develop = invest && extensions.length < capacity
  const damaged = roads.filter((o) => o.hits < o.hitsMax * 0.65).sort((a, b) => a.hits - b.hits)[0]
  const busy = new Set([...structures, ...sites].map((o) => key(o.pos)))
  const towerSite = defense?.enabled && sites.find(s => s.structureType === STRUCTURE_TOWER)
  const towerCount = structures.filter(s => s.my && s.structureType === STRUCTURE_TOWER).length
  const towerGoal = defense?.enabled ? Math.min(2, CONTROLLER_STRUCTURES[STRUCTURE_TOWER][level] || 0) : 0
  const wantTower = towerCount < towerGoal && invest && !state.hold && extensions.length >= 5
  const storeSafe = level >= 6 && !state.hold && invest && !develop && !wantTower && !towerSite &&
    !ext && !defense?.status?.threats && !defense?.status?.deficit
  const reserve = Memory.v13eStatus?.sustain?.reserve || 0
  if (reserve && !wantTower && !towerSite) state.hold = true
  const status = { active: !!vault, stock: vault?.store[E] || 0, goal: sustain.target(room),
    progress: vaultSite?.progress, cost: vaultSite?.progressTotal, eligible: !!storeSafe, reserve }
  if (Memory.v13eStatus) Memory.v13eStatus.storage = status
  if (defense?.enabled) {
    defense.status.goal = towerGoal
    if (towerSite) defense.status.construction = [towerSite.pos.x, towerSite.pos.y, towerSite.progress]
  }
  const budget = level >= 4 ? 8 : level >= 3 ? 5 : level >= 2 ? 3 : 1
  let paving = false,
    building = false,
    vaultStarted = false
  if (wantTower && !towerSite && stock >= 250 && (state.retryTower || 0) <= Game.time) {
    const anchor = require('defense').placement(room, sp)
    const p = structureSite(state, sp, home, P, busy, anchor) ||
      structureSite(state, sp, home, P, busy)
    const code = p ? room.createConstructionSite(p, STRUCTURE_TOWER) : ERR_INVALID_TARGET
    defense.status.siteCode = code
    if (code === OK) {
      busy.add(key(p))
      building = true
    } else state.retryTower = Game.time + 100
  }
  if (storeSafe && !reserve && !room.storage && !vaultSite && !building &&
      room.energyAvailable === room.energyCapacityAvailable && (state.retryStorage || 0) <= Game.time) {
    const p = structureSite(state, sp, home, P, busy)
    status.siteCode = p ? room.createConstructionSite(p, STRUCTURE_STORAGE) : ERR_INVALID_TARGET
    if (status.siteCode === OK) {
      busy.add(key(p))
      building = vaultStarted = true
    } else state.retryStorage = Game.time + 100
  }
  if (
    !towerSite && !building &&
    level >= 2 &&
    !develop &&
    economy >= Math.min(8, home.length * 4 + 1) &&
    !road &&
    roads.length < budget &&
    stock >= 250
  ) {
    const p = roadSite(state, room, sp, P, roads, busy)
    if (p && room.createConstructionSite(p, STRUCTURE_ROAD) === OK) {
      busy.add(key(p))
      paving = true
    }
  }
  if (develop && !ext && !towerSite && !building && stock >= 200 && !paving) {
    const p = structureSite(state, sp, home, P, busy)
    if (p && room.createConstructionSite(p, STRUCTURE_EXTENSION) === OK) building = true
  }
  const target = towerSite || ext || (storeSafe && vaultSite)
  if (target || road || damaged) state.need = sp.store.getFreeCapacity(E)
  for (const c of masons) if (!c.spawning) service(c, target, sp, state)
  if (paver && !paver.spawning) service(paver, road || damaged, sp, state)

  const porter = (!target && masons.find(c => !c.spawning)) ||
    (!road && !damaged && paver && !paver.spawning && paver)
  if (vault && porter) sustain.shuttle(porter, sp, walk)
  if ((target || building) && !masons.length) {
    const body = (towerSite || (building && wantTower) || vaultStarted || (vaultSite && target === vaultSite)) && room.energyCapacityAvailable >= 500 ?
      [WORK, WORK, CARRY, CARRY, CARRY, MOVE, MOVE, MOVE] : [WORK, WORK, CARRY, MOVE]
    return { ...order('b', body), critical: !!(towerSite || (building && wantTower)) }
  }
  if ((road || paving || damaged || (vault?.store[E] && !masons.length)) && !paver) return order('d', [WORK, CARRY, CARRY, MOVE, MOVE])
  return null
}

'use strict'
const E = RESOURCE_ENERGY

// At most four full-time vehicles. The outgoing cohort can overlap a successor
// for its remaining lifetime, but never creates an extra permanent slot.
function fleet(trucks, info, pairs, goal, refill) {
  const price = pairs * (BODYPART_COST[CARRY] + BODYPART_COST[MOVE])
  const build = pairs * 2 * CREEP_SPAWN_TIME
  const travel = info.source.steps
  const lead = build + travel + 10
  const spacing = Math.max(build, Math.ceil(price / Math.max(5, refill)))
  const live = trucks.filter(c => !c.spawning).sort((a,b) => a.ticksToLive - b.ticksToLive)
  let dueIn = Infinity
  for (let n = 0; n < live.length; n++) {
    // Count all younger trucks and any successor already being spawned.
    const missing = goal - (trucks.length - n - 1)
    if (missing > 0) dueIn = Math.min(dueIn, live[n].ticksToLive - lead - (missing - 1) * spacing)
  }
  return { lead, spacing, price, goal, dueIn: Number.isFinite(dueIn) ? dueIn : null,
    due: dueIn <= 0, fleet: trucks.length, nextExpiry: live[0]?.ticksToLive ?? null }
}

// Forecast before local dispatch. The remote planner rechecks visibility,
// ownership, safety and profitability this tick before authorizing a spawn.
function budget(sp, target, info, team, plan, canDispatch) {
  const room = sp.room
  const current = info && Game.rooms[target] && !info.blocked && Game.time - info.seen <= 1
  const reserve = canDispatch && current && plan && plan.due &&
    !sp.spawning && room.energyCapacityAvailable >= plan.price &&
    team.some(c => !c.spawning && c.memory.role === 'rm') ? plan.price : 0
  if (Memory.v13eStatus) Memory.v13eStatus.sustain = { target, ...plan, reserve }
  return reserve
}

function storage(room) {
  const s = room.storage
  if (room.controller.level >= 4 && s && s.my && s.isActive()) return s
}

function target(room) {
  // A small reserve for succession waves, not an unlimited sink for upgrades.
  return Math.max(1800, 4 * room.energyCapacityAvailable)
}

function deposit(room, spare) {
  const s = storage(room)
  if (!s || !s.store.getFreeCapacity(E)) return
  if (spare || (room.energyAvailable >= room.energyCapacityAvailable && s.store[E] < target(room))) return s
}

// Use a builder or paver between projects. It never withdraws from Spawn.
// A refill cancelled by an incoming load returns its surplus to storage.
function shuttle(c, sp, walk) {
  const room = sp.room
  const s = storage(room)
  if (!s) return
  const gap = room.energyCapacityAvailable - room.energyAvailable
  if (c.store[E] === 0) {
    if (gap <= 0 || !s.store[E]) return
    if (!c.pos.isNearTo(s)) return walk(c, s.pos, 1)
    c.withdraw(s, E, Math.min(c.store.getFreeCapacity(E), gap, s.store[E]))
    return
  }
  const receiver = sp.store.getFreeCapacity(E) ? sp :
    room.find(FIND_MY_STRUCTURES).find(o => o.structureType === STRUCTURE_EXTENSION &&
      o.isActive() && o.store.getFreeCapacity(E)) || s
  if (!c.pos.isNearTo(receiver)) walk(c, receiver.pos, 1)
  else if (receiver.store.getFreeCapacity(E)) c.transfer(receiver, E)
}

module.exports = { fleet, budget, storage, target, deposit, shuttle }

'use strict'
// Pick the vehicle with the most immediately reachable cargo. Avoid waiting
// behind another vehicle when a miner can already hand off to a neighbour.
function select(local, team, bay) {
  let best,
    score = -Infinity
  const e = RESOURCE_ENERGY
  for (const t of local) {
    if (!t.store.getFreeCapacity(e)) continue
    let supply = 0
    for (const m of team) if (m.store[e] && m.pos.isNearTo(t)) supply += m.store[e]
    const load = Math.min(supply, t.store.getFreeCapacity(e))
    const rank =
      (load ? 500 : 0) +
      load +
      t.store[e] / 3 -
      t.pos.getRangeTo(bay) * 35 +
      Math.min(12, t.memory.queue || 0)
    if (rank > score) {
      score = rank
      best = t
    }
  }
  for (const t of local) t.memory.queue = t === best ? 0 : Math.min(12, (t.memory.queue || 0) + 1)
  return best
}
// A partially loaded truck that is making no progress must vacate the bay.
// Count only actual store increases observed on the next tick.
function monitor(t) {
  const e = RESOURCE_ENERGY,
    m = t.memory,
    n = t.store[e]
  if (m.sample === Game.time - 1 && n > m.previous)
    Memory.v13e.dockLoads = (Memory.v13e.dockLoads || 0) + 1
  m.idle = m.sample === Game.time - 1 && n === m.previous ? (m.idle || 0) + 1 : 0
  m.sample = Game.time
  m.previous = n
  if (m.idle >= 6 && n >= 50) {
    m.out = true
    m.idle = 0
    return true
  }
  return false
}
module.exports = { select, monitor }

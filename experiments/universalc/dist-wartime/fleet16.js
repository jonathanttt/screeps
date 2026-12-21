'use strict'
// Keep the distance estimate for bootstrap. At scale, adjust it by at most
// one 6-CARRY truck in either direction without retiring any living creep.
function enabled(sp, P) {
  return (
    Memory.v13eFleetOff !== true &&
    sp.room.controller.level >= 3 &&
    sp.room.energyCapacityAvailable >= (P.steps[4] > 25 ? 650 : 700)
  )
}

function lineKey(f) {
  return (f.pos.y * 50 + f.pos.x) * 2500 + f.bay.y * 50 + f.bay.x
}

function review(line) {
  const mean = line.stock / line.samples
  const queued = line.queue / line.samples
  const rate = line.harvest / line.samples
  const busy = queued >= 0.35
  // A pile plus a queue indicates blocked loading. More vehicles cannot
  // correct that. Do not spend on leftover stock after a miner disappears.
  let reason = 'hold'
  if (busy && mean >= 450) reason = 'blocked'
  else if (rate >= 5 && mean >= 450 && line.backlog >= 50 && !busy) {
    line.extra = Math.min(6, line.extra + 2)
    reason = 'backlog'
  } else if (busy && mean < 100 && rate >= 5) {
    line.extra = Math.max(-2, line.extra - 2)
    reason = 'queue'
  } else if (rate < 5 || (mean < 100 && line.extra > 0) || (mean > 200 && line.extra < 0)) {
    line.extra -= Math.sign(line.extra)
    reason = 'settle'
  }
  line.last = { tick: Game.time, mean, queued, rate, reason }
  line.samples = line.stock = line.queue = line.backlog = line.harvest = 0
}

function observe(sp, P, flows, piles, trucks) {
  const home = Memory.v13e
  if (!enabled(sp, P)) {
    if (home.fleet16) delete home.fleet16
    return
  }
  const room = sp.room.name
  let state = home.fleet16
  if (state?.tick === Game.time && state.room === room) return
  if (state?.room !== room || state.tick !== Game.time - 1 || !Array.isArray(state.lines))
    state = home.fleet16 = { room, lines: [] }
  state.tick = Game.time
  state.lines.length = flows.length
  for (const { f, src, team } of flows) {
    const key = lineKey(f)
    let line = state.lines[f.i]
    if (line?.key !== key)
      line = state.lines[f.i] = { key, extra: 0, samples: 0, stock: 0, queue: 0, backlog: 0, harvest: 0 }
    // Source depletion on consecutive ticks is a conservative measurement.
    // Ignore replenishment and depletion while no local miner was present.
    if (line.mining && src && line.energy > src.energy) line.harvest += line.energy - src.energy
    line.energy = src?.energy
    line.mining = team.some((c) => c.pos.isNearTo(f.pos) && c.getActiveBodyparts(WORK) > 0)
    // Only count stock reachable from the loading tile. Piles on the
    // opposite side of a wall should never cause an extra spawn.
    line.pile = 0
    for (const p of piles)
      if (p.pos.isNearTo(f.pos) && p.pos.isNearTo(f.bay)) line.pile += p.amount
    line.waiting = 0
    for (const t of trucks)
      if (t.memory.field === f.i && !t.memory.out && t.pos.inRangeTo(f.bay, 2)) line.waiting++
    line.stock += line.pile
    if (line.pile >= 350) line.backlog++
    if (line.waiting >= 2) line.queue++
    if (++line.samples >= 100) review(line)
  }
}

function target(sp, P, f, base) {
  if (f.j || !enabled(sp, P)) return base
  const state = Memory.v13e?.fleet16
  if (state?.tick !== Game.time || state.room !== sp.room.name) return base
  const line = state.lines[f.i]
  if (!line || line.key !== lineKey(f) || !Number.isFinite(line.extra)) return base
  line.base = base
  line.goal = Math.max(6, Math.min(36, base + line.extra))
  return line.goal
}

module.exports = { observe, target }

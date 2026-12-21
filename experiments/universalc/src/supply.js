'use strict'
const E = RESOURCE_ENERGY

// Empty home trucks only. The caller already removed this vehicle from the
// allocation. Never count piles across a wall, nor add a truck to a queue.
function choose(candidates, rank, allocation, from, parts, lines) {
  const origin = candidates.find((d) => d.f.i === from)
  if (origin && allocation[from] * 3 < origin.goal * 2) return from
  let best = from, score = Infinity
  for (const d of candidates) {
    const i = d.f.i, line = lines[i]
    if (origin && i !== from && allocation[i] + parts > Math.ceil(d.goal / 6) * 6 + 6) continue
    let cost = rank(d)
    if (line?.pile > 300 && line.waiting < 2) {
      if (d.src && !d.src.energy && !d.stored) cost -= 0.4
      cost -= Math.min(0.48, (line.pile - 300) / 1500)
    }
    if (cost < score) {
      best = i
      score = cost
    }
  }
  return best
}

// Controller supply is re-evaluated each tick from the actual crew, cargo and
// stock. No saved object references and no credit for a departed vehicle.
function plan({ sp, workers, trucks, seats, bays, stores, need, flows }) {
  const docks = bays.map((pos, i) => ({ pos, i, work: 0, stock: stores[i]?.amount || 0 }))
  const status = { present: 0, dry: 0, work: 0, stock: 0, funding: 0, protected: 0 }
  if (Memory.v13eStatus) Memory.v13eStatus.supply = status
  for (const u of workers) {
    const d = docks[seats[u.memory.slot]?.bay]
    if (!d || !u.pos.inRangeTo(sp.room.controller, 3)) continue
    d.work += u.getActiveBodyparts(WORK)
    d.stock += u.store[E]
    status.present++
    if (!u.store[E]) status.dry++
  }
  const active = docks.filter((d) => d.work)
  for (const d of active) {
    status.work += d.work
    status.stock += d.stock
  }
  if (!active.length || trucks.length < 2) return
  // A recovering colony must fund its miners and first trucks first.
  if (flows.some((d) => !d.team.some((m) => m.ticksToLive > 50))) return
  const time = (sp.spawning?.remainingTime || 0) - 3
  const loads = []
  for (const t of trucks) {
    if (!t.store[E] || t.room.name !== sp.room.name || t.memory.yieldUntil > Game.time) continue
    const move = t.getActiveBodyparts(MOVE)
    if (!move) continue
    const delay = Math.ceil(t.fatigue / (2 * move))
    const range = t.pos.getRangeTo(sp)
    const dock = !t.memory.refill && t.memory.out && docks[t.memory.dock]
    // Include a last-mile delivery already committed to a hungry station.
    const close = dock?.work && range > 3 && t.pos.getRangeTo(dock.pos) + delay <= 7
    const eta = range + delay + Math.ceil(t.store[E] / 50) - 1
    const charge = t.memory.out && !close && eta <= time && t.ticksToLive > eta ? t.store[E] : 0
    status.funding += charge
    if (!t.memory.refill) loads.push({ t, dock, close, charge, delay })
  }
  let best, score = Infinity
  for (const { t, dock, close, charge, delay } of loads) {
    // Release a half-full truck from the loading dock only when a dry station
    // cannot wait for a full load. Never use an anticipated pickup as funding.
    const early = !t.memory.out
    if (early && (t.store[E] < t.store.getCapacity(E) / 2 || !t.pos.isNearTo(flows[t.memory.field].f.bay))) continue
    if (!early && !need) continue
    if (need && !close && (time <= 0 || status.funding - charge < need)) continue
    for (const d of active) {
      if (dock?.work && d !== dock) continue
      const eta = t.pos.getRangeTo(d.pos) + delay
      if (t.ticksToLive <= eta || (need && !close && eta > time + 3)) continue
      if (early && (eta > 14 || d.stock > 2 * d.work)) continue
      let stock = d.stock
      for (const other of loads) {
        if (other.t === t || other.dock !== d || (need && !other.close)) continue
        if (other.t.pos.getRangeTo(d.pos) + other.delay <= eta + 4) stock += other.t.store[E]
      }
      const runway = stock / d.work
      if (runway > eta + 4) continue
      const cost = Math.max(eta, runway) - (close ? 4 : dock ? 2 : 0) - Math.min(2, t.store[E] / d.work / 8)
      if (cost < score) {
        best = { t, d, eta, early }
        score = cost
      }
    }
  }
  if (!best) return
  const { t, d, eta, early } = best
  t.memory.out = true
  t.memory.dock = d.i
  status.protected = t.store[E]
  status.eta = eta
  status.early = early
  return t
}

module.exports = { choose, plan }

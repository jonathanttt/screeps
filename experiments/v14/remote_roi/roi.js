'use strict'
// Source income is measured after unloading at home. An intent can fail,
// so neither a harvest nor a successful transfer() call is counted here.
function cost(c) {
  let value = 0
  for (const p of c.body) value += BODYPART_COST[p.type]
  return value
}
function cycle(f) {
  return Math.ceil(Math.max(f.weight, f.delivery) * 2 + 12)
}
// One unreserved source regenerates 5/tick. Budget for two light miners
// and full 3-CARRY trucks, including travel before the first receipt.
function pilotMargin(f) {
  const trip = cycle(f)
  const trucks = Math.ceil(5 * trip / 150)
  return 5 * Math.max(0, 1500 - trip - 60) - (550 + trucks * 300)
}
function dispatch(mask, remote, crew, sp) {
  const now = Game.time
  const state = Memory.roi || (Memory.roi = {
    sources: {}, returned: 0, fleet: 0, claims: 0, bookings: 0
  })
  for (const f of remote) {
    if (!state.sources[f.i]) state.sources[f.i] = {
      opened: 0, returned: 0, spent: 0, last: 0, margin: pilotMargin(f)
    }
  }
  const netUnload = [0, 0, 0, 0]
  for (const c of crew) {
    const m = c.memory
    if (m.role !== 'm' && m.role !== 'c') continue
    const ledger = state.sources[m.field]
    if (!ledger) continue
    if (!m.roiPaid) {
      const price = cost(c)
      ledger.spent += price
      state.fleet += price
      m.roiPaid = true
    }
    if (m.role !== 'c' || c.spawning) continue
    // Net all trucks on the same line. A truck-to-truck handoff in
    // the home room must not count twice, even when both move away.
    if (m.roiCargo != null) netUnload[m.field] += m.roiCargo - c.store[RESOURCE_ENERGY]
    if (c.room.name === sp.room.name) m.roiCargo = c.store[RESOURCE_ENERGY]
    else delete m.roiCargo
  }
  for (const f of remote) {
    const qty = netUnload[f.i]
    if (qty > 0) {
      state.sources[f.i].returned += qty
      state.sources[f.i].last = now
      state.returned += qty
    }
  }
  // Keep the original safety checks. For an expensive second line wait
  // briefly for proof of a working homeward route, but never deadlock both.
  const first = remote.length && state.sources[remote[0].i]
  for (const f of remote) {
    const bit = 1 << f.i
    if (!(mask & bit)) continue
    const line = state.sources[f.i]
    if (line.margin <= 0) {
      mask &= ~bit
      continue
    }
    if (!line.opened && line !== first && cycle(f) > 135 &&
        first.opened && !first.returned && now - first.opened < 300) {
      mask &= ~bit
      continue
    }
    if (!line.opened) line.opened = now
  }
  state.mask = mask
  state.net = state.returned - state.fleet - state.claims
  return mask
}

// Extra throughput over neutral regeneration must pay for a CLAIM body
// and incremental trucking. Budget half a refill cycle for the first claim.
// Never let an early sample of sparse traffic lock the mine at neutral rate.
function gain(f, line, approach, right, expiry, now) {
  const trip = cycle(f)
  const age = Math.max(1, now - line.opened)
  const measured = line.returned / age
  // The historical mean contains the neutral trial, even when right is
  // currently true. Give half weight to measured neutral throughput as a
  // predictor for newly funded hauling capacity.
  const potential = right ? Math.min(5, Math.max(measured / 2, measured - 5)) :
    Math.min(5, measured)
  const confidence = Math.min(1, age / 1500)
  const extra = 5 * (1 - confidence) + potential * confidence
  const ticks = Math.max(0, 600 - approach - (right && expiry >= approach ? 0 : 150))
  const fleetCost = (Math.ceil(5 * trip / 50) * 100 + 150) * ticks / 1500
  return extra * ticks - fleetCost
}
function reserve(remote, agents, approach, right, expiry) {
  const state = Memory.roi
  if (!state) return false
  for (const c of agents) {
    if (!c.memory.roiPaid) {
      state.claims += cost(c)
      state.bookings++
      c.memory.roiPaid = true
    }
  }
  // A lone CLAIM part cannot build up a lasting buffer by itself.
  // Bring its replacement in early enough to overlap the outgoing agent.
  state.net = state.returned - state.fleet - state.claims
  if (right && expiry > approach + 140) return false
  let extra = 0
  for (const f of remote) {
    const line = state.sources[f.i]
    if (!line || !line.opened || !(state.mask & (1 << f.i))) continue
    if (line.returned < 100 || Game.time - line.last > Math.max(600, cycle(f) * 3)) continue
    extra += gain(f, line, approach, right, expiry, Game.time)
  }
  state.reserveGain = Math.floor(extra)
  return extra > 650
}
module.exports = {dispatch, reserve, pilotMargin, gain}

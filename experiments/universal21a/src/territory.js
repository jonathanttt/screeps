'use strict'

// Single operating room. Keep real delivery counters independent of a
// reservation's nominal output. Durations are in ticks, costs in energy.
const REVIEW = 500
const FRESH = 100

function risk(room, owner) {
  const ctrl = room.controller
  if (!ctrl) return 'no-controller'
  if (ctrl.owner || ctrl.my) return 'owned'
  if (ctrl.reservation && ctrl.reservation.username !== owner) return 'reserved'
  if (
    room.find(FIND_HOSTILE_POWER_CREEPS).length ||
    room.find(FIND_HOSTILE_STRUCTURES).length ||
    room.find(FIND_HOSTILE_CONSTRUCTION_SITES).length
  ) return 'occupied'
  const units = room.find(FIND_HOSTILE_CREEPS)
  // Even a passive passer triggers a retreat. Only the scout's delay differs.
  if (!units.length) return
  if (units.every(c => c.body?.length && c.body.every(part => part.type === MOVE))) return 'passer'
  return 'occupied'
}

function inspect(room, owner, info, now) {
  const ctrl = room.controller, reserve = ctrl?.reservation
  info.owner = ctrl?.my ? 'self' : ctrl?.owner ? 'other' : 'none'
  info.reservation = !reserve ? 'none' : reserve.username === owner ? 'self' : 'other'
  info.reserveEnd = reserve ? now + reserve.ticksToEnd : 0
  if (info.baseline === undefined) info.baseline = info.delivered || 0
  const stop = risk(room, owner)
  if (stop) {
    const delay = stop === 'passer' ? 20 :
      stop === 'reserved' ? Math.min(REVIEW, Math.max(20, reserve.ticksToEnd)) : REVIEW
    // A passing scout cannot shorten an existing threat cooldown.
    if (!(info.retry > now + delay)) {
      info.blocked = stop
      info.retry = now + delay
    }
    info.reserved = 0
    return false
  }
  if (info.retry > now) return false
  if (info.blocked) {
    // Cargo sent home on a withdrawal is earned, but not evidence that
    // the reopened route works. Require a new delivery before reinvesting.
    info.baseline = info.delivered || 0
    delete info.travel
    delete info.investment
  }
  info.reserved = reserve?.ticksToEnd || 0
  return true
}

function due(info, now, active) {
  if (info.retry > now) return false
  if (info.blocked && info.retry) return true
  return !info.seen || now - info.seen > (active ? REVIEW : FRESH)
}

function estimate(info, cap) {
  const s = info.source
  const route = s.steps + s.cost + 6
  const cycle = Math.max(route, Math.min(2 * route, info.travel || 0))
  const work = cap >= 650 ? 5 : cap >= 550 ? 4 : 3
  const pairs = Math.min(6, Math.floor(cap / 100))
  // One neutral source operating over a single generation. Include both
  // transport and miner setup before ranking affordable adjacent rooms.
  const cars = Math.min(4, Math.ceil(5 * cycle / (pairs * 50)))
  const rate = Math.min(5, cars * pairs * 50 / cycle)
  const setup = work * 100 + 150 + cars * pairs * 100
  const net = Math.floor(rate * Math.max(0, 1500 - 3 * s.cost - cycle) - setup)
  return { cycle, net }
}

function credit(info, amount, travel, now, withdrawn = false) {
  if (!(amount > 0)) return
  info.delivered = (info.delivered || 0) + amount
  if (info.blocked || withdrawn) {
    // Late salvage counts as income but cannot authorize a reopened lease.
    info.baseline = info.blocked ? info.delivered : (info.baseline || 0) + amount
    return
  }
  info.lastUnload = now
  // Travel is measured only for uninterrupted trips on the primary route.
  // Time in a queue waiting for a source to regenerate is not travel time.
  if (travel > 0 && travel < 1500)
    info.travel = info.travel ? Math.round((3 * info.travel + travel) / 4) : travel
}

function invest(info, cap, extraction, carry, now) {
  const { cycle, net } = estimate(info, cap)
  const rate = Math.min(carry / cycle, extraction)
  const delivered = Math.max(0, (info.delivered || 0) - (info.baseline || 0))
  const recent = delivered >= 100 && Number.isFinite(info.lastUnload) &&
    now >= info.lastUnload && now - info.lastUnload <= Math.max(400, cycle * 3)
  const window = info.ctrl ? Math.max(0, 600 - info.ctrl.cost - 300) : 0
  const gain = Math.floor(Math.max(0, rate - 5) * window)
  return { cycle, net, delivered, recent, gain, profitable: recent && net > 0 && gain > 650 }
}

module.exports = { FRESH, REVIEW, inspect, due, estimate, credit, invest }

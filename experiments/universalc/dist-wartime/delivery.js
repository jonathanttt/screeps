'use strict'
// Reserve a particular delivery across ticks. A moving truck is closer to
// its Extension each tick but can be farther from the Spawn than a newcomer.
const E = RESOURCE_ENERGY
function dispatch(tr, sp, go, used, remaining) {
  const m = tr.memory
  const all = [
    sp,
    ...sp.room.find(FIND_MY_STRUCTURES, { filter: (o) => o.structureType === STRUCTURE_EXTENSION }),
  ]
  const candidates = all.filter((o) => o.store.getFreeCapacity(E) > 0 && !used.has(o.id))
  const current = candidates.find((o) => o.id === m.refill && Game.time < m.refillEnd)
  if (!current && m.refill) {
    const expired = Game.time >= m.refillEnd
    delete m.refill
    delete m.refillEnd
    if (expired) {
      m.yieldUntil = Game.time + 5
      return null
    }
  }
  if (m.yieldUntil > Game.time || !tr.store[E] || !remaining || !candidates.length) return null
  const target = current || candidates.sort((a, b) => tr.pos.getRangeTo(a) - tr.pos.getRangeTo(b))[0]
  const amount = Math.min(remaining, tr.store[E], target.store.getFreeCapacity(E))
  if (!tr.pos.isNearTo(target)) {
    if (!current) {
      m.refill = target.id
      m.refillEnd = Game.time + tr.pos.getRangeTo(target) * 2 + 8
    }
    used.add(target.id)
    go(tr, target.pos, 1)
    return { amount, empty: false }
  }
  delete m.refill
  delete m.refillEnd
  if (tr.transfer(target, E, amount) !== OK) return null
  if (target !== sp) Memory.v13e.extCharged = (Memory.v13e.extCharged || 0) + amount
  used.add(target.id)
  return { amount, empty: tr.store[E] === amount }
}
module.exports = { dispatch }

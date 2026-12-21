'use strict'

// Raw room objects, no power effects, no boosts. Range is Chebyshev distance.
const range = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
const parts = (creep, type) => creep.body.reduce((n, p) =>
  n + Number(p.type === type && p.hits !== 0), 0)

// Theoretical damage. A tower with less than 10 energy cannot fire this tick.
function towerPower(tower, target) {
  const distance = Math.min(20, Math.max(5, range(tower, target)))
  return 600 - 30 * (distance - 5)
}

// Call once per room so every powered tower focuses the same target.
// focus: remove attack/dismantle capability first. healer: remove support first.
// Within a class, favor the shortest estimated kill, including nearby healing.
function chooseTarget(towers, hostiles, mode = 'focus') {
  const ready = towers.filter(t => t.store?.energy >= 10 && t.hits !== 0)
  if (!ready.length) return null
  const live = hostiles.filter(c => c.hits > 0 && !c.spawning && Array.isArray(c.body))
  let best = null, priority = 0, eta = Infinity
  for (const target of live) {
    const armed = parts(target, 'attack') || parts(target, 'ranged_attack') || parts(target, 'work')
    const healer = parts(target, 'heal')
    if (!armed && !healer) continue // A passing MOVE-only scout costs no ammunition.
    const rank = (mode === 'healer' ? healer : armed) ? 2 : 1
    const volley = ready.reduce((sum, t) => sum + towerPower(t, target), 0)
    const healing = live.reduce((sum, c) => {
      const d = range(c, target)
      return sum + parts(c, 'heal') * (d <= 1 ? 12 : d <= 3 ? 4 : 0)
    }, 0)
    const ticks = volley > healing ? Math.ceil(target.hits / (volley - healing)) : Infinity
    if (rank > priority || (rank === priority &&
      (ticks < eta || (ticks === eta && String(target._id) < String(best._id))))) {
      best = target
      priority = rank
      eta = ticks
    }
  }
  return best
}

module.exports = { chooseTarget, towerPower }

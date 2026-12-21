'use strict'

// Input: single-room engine objects, with absolute expiration ticks. Returns
// advice only. Applying an intent costs 1 charge on success, protects from the
// next tick (end = tick + 20000), cooldown 50000 except in novice rooms.
// A multi-room caller must also check for active protection elsewhere.
const { towerPower } = require('./tower.js')
const downgrade = [0, 20000, 10000, 20000, 40000, 80000, 120000, 150000, 200000]
const range = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
const count = (c, type) => c.body.filter(p => p.type === type && p.hits !== 0).length
const hold = reason => ({ activate: false, reason })
const trigger = reason => ({ activate: true, reason })

// Conservative emergency policy for one unboosted attacker + support.
// Assume constant bodies, focus fire, no tower refill or power effects.
// Each 10 energy funds one volley. Stop when all towers are empty or their
// damage cannot beat visible healing. Stationary positions are an estimate.
function killTime(target, hostiles, towers) {
  const healing = hostiles.reduce((sum, h) => {
    const d = range(h, target)
    return sum + count(h, 'heal') * (d <= 1 ? 12 : d <= 3 ? 4 : 0)
  }, 0)
  const batteries = towers.filter(t => t.hits !== 0 && t.store?.energy >= 10)
    .map(t => ({ shots: Math.floor(t.store.energy / 10), power: towerPower(t, target) }))
  let hp = target.hits
  for (let turn = 1; turn <= 100; turn++) {
    const net = batteries.reduce((sum, t) => sum + (turn <= t.shots ? t.power : 0), 0) - healing
    if (net <= 0) return Infinity
    hp -= net
    if (hp <= 0) return turn
  }
  return Infinity
}

function decide({ tick, controller: c, hostiles = [], assets = [], towers = [], mode = 'off' }) {
  if (mode === 'off') return hold('off')
  if (!c?.user || !c.level || c.my === false) return hold('not-owned')
  if (c.safeMode > tick) return hold('active')
  if (!(c.safeModeAvailable > 0)) return hold('no-charge')
  if (c.safeModeCooldown != null && c.safeModeCooldown >= tick) return hold('cooldown')
  if (c.upgradeBlocked > tick) return hold('upgrade-blocked')
  if (c.downgradeTime < tick + downgrade[c.level] / 2 - 5000) return hold('downgrade')

  const live = hostiles.filter(h => h.hits > 0 && !h.spawning && Array.isArray(h.body))
  const protectedAssets = assets.concat(towers).filter(a => a.hits > 0 && !a.spawning &&
    ['creep', 'spawn', 'extension', 'tower', 'storage'].includes(a.type))
  for (const h of live) {
    const melee = 30 * count(h, 'attack')
    const ranged = 10 * count(h, 'ranged_attack')
    const work = 50 * count(h, 'work')
    const claim = count(h, 'claim')
    if (!melee && !ranged && !work && !claim) continue
    if (mode === 'entry') return trigger('armed-entry')
    // Claim attacks may prevent activation next tick. Move-only scouts and
    // isolated healers never consume a charge.
    if (claim && range(h, c) <= 2 && (mode === 'near' || mode === 'fallback'))
      return trigger('controller-risk')
    let eta
    for (const asset of protectedAssets) {
      const structure = asset.type !== 'creep'
      const contact = Math.max(melee, structure ? work : 0)
      if (!contact && !ranged) continue
      // Allow one step by each moving party before protection takes effect.
      const d = range(h, asset)
      if (d > (ranged ? 3 : 1) + (structure ? 1 : 2)) continue
      if (mode === 'near') return trigger('in-reach')
      if (mode === 'damage' && asset.hits < asset.hitsMax) return trigger('damage-in-reach')
      if (mode !== 'fallback') continue
      if (eta == null) eta = killTime(h, live, towers)
      if (!Number.isFinite(eta)) return trigger('insufficient-fire')
      // Assume full offensive output from first possible contact. The enemy
      // can still attack during the volley that kills it.
      const delay = Math.ceil(Math.max(0, d - (ranged ? 3 : 1)) / (structure ? 1 : 2))
      if (delay + Math.ceil(asset.hits / (contact + ranged)) <= eta)
        return trigger('asset-at-risk')
    }
  }
  return hold('no-trigger')
}

module.exports = { decide }

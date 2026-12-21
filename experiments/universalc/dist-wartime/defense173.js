// From experiment/v17.3-survival-defense @ 69d1261, decision layer only.
'use strict'
const parts={}
parts['tower']=(()=>{const module={exports:{}};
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

return module.exports})()
parts['safe']=(()=>{const module={exports:{}};
'use strict'

// Input: single-room engine objects, with absolute expiration ticks. Returns
// advice only. Applying an intent costs 1 charge on success, protects from the
// next tick (end = tick + 20000), cooldown 50000 except in novice rooms.
// A multi-room caller must also check for active protection elsewhere.
const { towerPower } = parts['tower']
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

return module.exports})()
parts['policy']=(()=>{const module={exports:{}};
'use strict'
const {chooseTarget} = parts['tower']
const {decide} = parts['safe']
function plan({tick,controller,hostiles,assets,towers},options={}){
  const {aim='focus',protection='fallback',start=0}=options
  const ready=towers.filter(t=>!t.off&&t.hits>0&&t.store?.energy>=10)
  const selected=chooseTarget(ready,hostiles,aim)
  const firing=selected && tick>=start && !(controller.safeMode>tick)
  const advice=decide({tick,controller,hostiles,assets,towers:firing?ready:[],mode:protection})
  // Never treat a requested safe mode as active on this tick.
  return {...advice,shots:firing?ready.map(t=>[t._id,selected._id]):[]}
}
module.exports={plan}


return module.exports})()
parts['v18-adapter']=(()=>{const module={exports:{}};
'use strict'
// Decision-only V18 bridge. No Memory writes, intents, network or deployment.
// V18 supplies the visible room objects and whether another room is protected.
const {plan} = parts['policy']
function read(o,type) {
  return {type:type||o.structureType,_id:o.id,x:o.pos.x,y:o.pos.y,
    hits:o.hits,hitsMax:o.hitsMax,body:o.body,spawning:!!o.spawning,
    off:typeof o.isActive==='function'&&!o.isActive(),store:{energy:o.store?.energy||0}}
}
function propose({tick,controller,creeps=[],structures=[],hostiles=[],protectedElsewhere=false}){
  if(!controller?.my||!Number.isSafeInteger(tick))return {activate:false,reason:'invalid-room',shots:[],refill:[]}
  const expiration=t=>t>0?tick+t:null
  const c={...read(controller,'controller'),my:true,user:'home',level:controller.level,
    safeModeAvailable:protectedElsewhere?0:controller.safeModeAvailable,
    safeMode:expiration(controller.safeMode),safeModeCooldown:expiration(controller.safeModeCooldown),
    upgradeBlocked:expiration(controller.upgradeBlocked),downgradeTime:expiration(controller.ticksToDowngrade)}
  if(!c.downgradeTime)c.safeModeAvailable=0
  const friendly=structures.filter(o=>o.my).map(s=>read(s))
  const towers=friendly.filter(s=>s.type==='tower'&&!s.off)
  const assets=friendly.concat(creeps.filter(o=>o.my).map(o=>read(o,'creep')))
  const observed=hostiles.filter(o=>!o.my).map(o=>read(o,'creep'))
  const advice=plan({tick,controller:c,assets,towers,hostiles:observed})
  // 250 is a reserve target for testing, not a guaranteed safe minimum.
  const refill=towers.filter(t=>t.store.energy<250).sort((a,b)=>a.store.energy-b.store.energy)
    .map(t=>({id:t._id,need:250-t.store.energy}))
  return {...advice,refill}
}
module.exports={propose}


return module.exports})()
module.exports=parts['v18-adapter']

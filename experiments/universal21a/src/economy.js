'use strict'
const E = RESOURCE_ENERGY
const decision = () => Memory.v13eStatus?.decision
const current = () => Memory.v13eStatus?.economy

function start(sp, workers, stores, war) {
  const d = decision()
  if (!d || war?.restart) return
  const room = sp.room, c = room.controller
  const bank = room.storage?.my && room.storage.isActive() ? room.storage.store[E] || 0 : 0
  const buffer = Math.max(0, d.buffer || 0)
  const status = Memory.v13eStatus.economy = {
    bank, buffer, workCap: d.workCap, mode: d.mode, action: 'hold'
  }
  if (c.level < 3 || c.level >= 8) return
  const state = Memory.v13e.invest || (Memory.v13e.invest = {})
  const last = state.last
  const stock = stores.reduce((n, p) => n + (p?.amount || 0), 0) +
    workers.reduce((n, u) => n + (u.pos.inRangeTo(c, 3) ? u.store[E] : 0), 0)
  status.stock = stock
  if (!last || Game.time - last.tick >= 300) {
    if (last) {
      const dt = Game.time - last.tick
      const spent = last.level === c.level ? c.progress - last.progress :
        last.level + 1 === c.level ? last.total - last.progress + c.progress : NaN
      if (Number.isFinite(spent) && spent >= 0 && dt <= 600) {
        const rate = Math.max(0, (spent + stock - last.stock) / dt)
        state.rate = Math.round((state.rate == null ? rate : state.rate * .55 + rate * .45) * 100) / 100
      } else delete state.rate
    }
    state.last = {tick: Game.time, level: c.level, progress: c.progress, total: c.progressTotal, stock}
  }
  status.rate = state.rate
}

// A scheduled replacement is already committed. Test only additional seats,
// using the worker's remaining productive lifetime, never a benchmark cutoff.
function fund(work, body, cost, travel, floor) {
  const s = current()
  if (!s || work < floor || s.rate == null || s.mode === 'sprint') return true
  const ticks = Math.max(0, CREEP_LIFE_TIME - travel)
  const gain = Math.floor(Math.min(body.filter(p => p === WORK).length * ticks,
    Math.max(0, (s.rate + 3 - work) * ticks + s.stock)))
  s.gain = gain
  s.fund = gain >= cost * 1.15
  return s.fund
}

// Keep fleet16's measurements. At RCL 3 only, allow one extra truck against
// confirmed backlog, and release the extra budget as soon as queuing starts.
function carry(sp, f, base, desired) {
  const s = current()
  const line = Memory.v13e?.fleet16?.lines?.[f.i]
  if (!s || !line || Memory.v13e.fleet16.tick !== Game.time) return desired
  if (['reserve','rebuild','emergency'].includes(s.mode)) return Math.min(base, desired)
  if (sp.room.controller.level !== 3 || line.last?.reason !== 'backlog' ||
      line.pile < 500 || line.waiting >= 2) return desired
  const goal = Math.min(36, base + 6)
  if (goal > desired) s.boost = f.i
  return Math.max(goal, desired)
}

// Select a single empty truck before loading intents. The normal refill,
// tower and controller dispatchers retain ownership of all loaded trucks.
function draw(sp, trucks, need, defense, go) {
  const s = current(), vault = sp.room.storage
  if (!s || !vault?.my || !s.bank || !trucks.length) return
  const critical = sp.room.energyAvailable < 300 || defense?.status?.threats > 0 ||
    s.mode === 'rebuild' || s.mode === 'emergency'
  const deficit = need + (defense?.status?.deficit || 0)
  const upgrade = !deficit && (s.mode === 'sprint' || s.mode === 'recover') &&
    s.stock < 150 && s.bank > s.buffer + 300
  const available = critical ? s.bank : s.bank - s.buffer
  if (available <= 0 || (!deficit && !upgrade)) return
  const rank = t => t.pos.getRangeTo(vault) - (t.memory.drawUntil >= Game.time ? 100 : 0)
  const tr = trucks.filter(t => !t.store[E] &&
    (t.memory.drawRetry || 0) <= Game.time).sort((a,b) => rank(a) - rank(b))[0]
  if (!tr) return
  const m = tr.memory
  const amount = Math.floor(Math.min(available, tr.store.getFreeCapacity(E), deficit || 300))
  if (amount <= 0) return
  if (!tr.pos.isNearTo(vault)) {
    if (!m.drawUntil) m.drawUntil = Game.time + tr.pos.getRangeTo(vault) * 3 + 8
    if (Game.time > m.drawUntil || go(tr, vault.pos, 1) === ERR_NO_PATH) {
      delete m.drawUntil
      m.drawRetry = Game.time + 30
      return
    }
    s.action = 'toStorage'
  } else {
    delete m.drawUntil
    if (tr.withdraw(vault, E, amount) !== OK) return
    m.out = true
    m.fromStorage = true
    s.action = 'withdraw'
    s.amount = amount
  }
  return tr
}

// Run after defense, Spawn and protected deliveries. Do not bounce a recent
// withdrawal back into storage or send the entire convoy away from upgrades.
function save(sp, tr, go) {
  const s = current(), vault = sp.room.storage
  if (!s || !vault?.my || !vault.isActive() || s.bank >= s.buffer || tr.memory.fromStorage ||
      s.action !== 'hold' || ['sprint','emergency','rebuild'].includes(s.mode)) return false
  const m = tr.memory
  const state = Memory.v13e.invest
  if (!state || (state.nextSave || 0) > Game.time || (m.saveRetry || 0) > Game.time) return false
  if (s.mode !== 'reserve' && s.stock < 100 && !m.saveUntil) return false
  const amount = Math.min(tr.store[E], s.buffer - s.bank, vault.store.getFreeCapacity(E))
  if (amount <= 0) return false
  if (!tr.pos.isNearTo(vault)) {
    if (!m.saveUntil) m.saveUntil = Game.time + tr.pos.getRangeTo(vault) * 3 + 8
    if (Game.time > m.saveUntil || go(tr, vault.pos, 1) === ERR_NO_PATH) {
      delete m.saveUntil
      m.saveRetry = Game.time + 30
      return false
    }
    s.action = 'toReserve'
    return true
  }
  delete m.saveUntil
  if (tr.transfer(vault, E, amount) !== OK) return false
  s.action = 'deposit'
  s.amount = amount
  state.nextSave = Game.time + (s.mode === 'reserve' ? 12 : 40)
  return true
}

// The transit module still handles room edges, light loads and remote paths.
// A 1:1 hauler loses no ticks on plains. Avoid road detours unless carrying
// enough weight for an actual travel-time saving.
function loadedGo(tr, pos, range, fallback) {
  const p = tr.pos
  if (!current() || tr.room.controller?.level < 3 || !tr.store[E] ||
      !p.x || !p.y || p.x === 49 || p.y === 49 || p.roomName !== pos.roomName)
    return fallback(tr, pos, range)
  if (tr.fatigue || p.inRangeTo(pos, range)) return
  const recovery = 2 * tr.getActiveBodyparts(MOVE)
  if (!recovery) return
  const weight = Math.ceil(tr.store[E] / CARRY_CAPACITY)
  const plainCost = Math.ceil(2 * weight / recovery)
  const swampCost = Math.ceil(10 * weight / recovery)
  return tr.moveTo(pos, {range, maxRooms: 1, reusePath: 4, plainCost, swampCost})
}
module.exports = {start, fund, carry, draw, save, current, loadedGo}

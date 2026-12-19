'use strict'
// In-memory observations for V13 universal. No game intents. All optional
// actions change a single existing V13 decision and require explicit consent.
const distance = (p, a) => Math.max(Math.abs(p.x - a[0]), Math.abs(p.y - a[1]))
const energy = c => c.store[RESOURCE_ENERGY] || 0
const worker = c => c.memory.role === 'u' || c.memory.role === 'w'
const flags = sp => {
  const f = Memory.v16Control
  return f && f.home === sp.room.name && f.shard === Game.shard.name ? f : {}
}
function risk(sp) {
  const r = sp.room
  if (r.find(FIND_HOSTILE_CREEPS).length || r.find(FIND_HOSTILE_POWER_CREEPS).length) return 'home-threat'
  const state = Memory.v13e.outposts
  const target = state && state.target
  if (!target) return 'home'
  const room = Game.rooms[target], info = state.rooms[target]
  if (info?.blocked) return 'blocked'
  if (!room) return 'unseen'
  const ctrl = room.controller
  if (!ctrl || ctrl.owner || (ctrl.reservation && ctrl.reservation.username !== sp.owner.username)
    || room.find(FIND_HOSTILE_CREEPS).length || room.find(FIND_HOSTILE_POWER_CREEPS).length
    || room.find(FIND_HOSTILE_STRUCTURES).length || room.find(FIND_HOSTILE_CONSTRUCTION_SITES).length) return 'blocked'
  return 'clear'
}
function observe(sp, P, crew) {
  const cfg = flags(sp), room = sp.room, now = Game.time
  if (cfg.off === true) {
    if (Memory.v16Review) delete Memory.v16Review
    return
  }
  const signature = [Game.shard.name, room.name, P.coords[0].join('/'), room.controller.level].join('|')
  let old = Memory.v16Review
  if (!old || old.key !== signature || now <= old.tick || now - old.tick > 10) old = null
  if (old && now - old.tick < 10) return
  const home = crew.filter(c => !c.memory.remote && !c.memory.infra && c.room.name === room.name)
  const live = home.filter(c => !c.spawning)
  const workers = live.filter(worker)
  const ready = workers.filter(c => c.pos.inRangeTo(room.controller, 3))
  const piles = room.find(FIND_DROPPED_RESOURCES).filter(p => p.resourceType === RESOURCE_ENERGY)
  const near = pair => piles.reduce((s,p) => s + (distance(p.pos,pair) <= 1 ? p.amount : 0), 0)
  const fields = P.coords[0].map((point,i) => {
    const line = live.filter(c => c.memory.field === i)
    const trucks = line.filter(c => c.memory.role === 'c')
    const queue = trucks.filter(c => !c.memory.out && distance(c.pos,P.docks[i]) <= 2).length
    const pile = near(point)
    const productive = line.some(c => c.memory.role === 'm' && c.ticksToLive > 50 && distance(c.pos,point) <= 1)
    const samples = productive && pile >= 350 && queue === 0 ?
      Math.min(4, (old?.fields?.[i]?.samples || 0) + 1) : 0
    return { point, pile, queue, samples, productive,
      loaded:trucks.reduce((s,c) => s + energy(c),0),
      carry:trucks.reduce((s,c) => s + c.getActiveBodyparts(CARRY),0) }
  })
  const r = risk(sp), level = room.controller.level
  const work = ready.reduce((s,c) => s + c.getActiveBodyparts(WORK),0)
  const available = ready.reduce((s,c) => s + energy(c),0)
  const atController = piles.reduce((n,p) => n + (p.pos.inRangeTo(room.controller,3) ? p.amount : 0),0)
  const ttl = workers.reduce((n,c) => Math.max(n,c.ticksToLive),0)
  const pending = home.some(c => c.spawning && worker(c))
  // Scaled body is 5 WORK, 1-2 CARRY, 2 MOVE. Walk time is conservative.
  const lead = (room.energyCapacityAvailable >= 700 ? 9 : 8) * CREEP_SPAWN_TIME
    + Math.ceil(P.costs[4] * 2.5) + 8
  const target = Memory.v13e.outposts?.target || null
  const last = Memory.v13e.remoteStatus
  const replacement = !pending && ttl <= lead
  const suggestion = r === 'home-threat' ? 'protect' : r === 'blocked' || r === 'unseen' ? 'verify-route'
    : level < 4 ? 'opening' : level > 4 ? 'monitor' : !fields.every(f => f.productive && f.carry >= 3) ? 'restore-mines'
    : replacement ? (atController >= lead + 100 ? 'check-upgrade-seat' : 'supply-before-handover') : fields.some(f => f.queue >= 2 && f.pile >= 350) ? 'clear-dock'
    : fields.some(f => f.samples >= 4) ? 'redirect'
    : work && available + atController < work * 3 ? 'feed-controller' : 'economy'
  Memory.v16Review = { key:signature, tick:now, level, risk:r, suggestion, fields,
    controller:{ work, ready:ready.length, available, ground:atController,
      empty:ready.filter(c => !energy(c)).length, ttl, pending, lead },
    energy:{ pool:room.energyAvailable, capacity:room.energyCapacityAvailable, storage:room.storage ? energy(room.storage) : 0 },
    route:{ target, delivered:last?.delivered || 0, reserved:last?.reserved || 0, checked:last?.tick ?? null },
    lastShift:old?.lastShift ?? null, lastHandover:old?.lastHandover ?? null }
}
function sample(sp, P, crew) {
  try { observe(sp,P,crew) }
  catch (e) { Memory.v16Review = { tick:Game.time, error:String(e.message).slice(0,100) } }
}
function eligible(sp, name) {
  const cfg = flags(sp), m = Memory.v16Review
  if (cfg.off === true || cfg[name] !== true || !m || m.error || m.level !== 4 ||
      sp.room.controller.level !== 4 || Game.time < m.tick || Game.time - m.tick >= 10 ||
      (m.risk !== 'home' && m.risk !== 'clear') || !m.fields.every(f => f.productive && f.carry >= 3)) return null
  return risk(sp) === m.risk ? m : null
}
// Called after the usual miner and first hauler orders but before extra trucks.
function handover(sp, crew, fields, seats, body) {
  try {
    const m = eligible(sp,'handover')
    if (!m || sp.spawning || !seats || m.lastHandover === Game.time) return
    const cost = body.reduce((n,p) => n + BODYPART_COST[p],0)
    if (sp.room.energyAvailable < cost) return
    const workers = crew.filter(worker)
    if (workers.some(c => c.spawning || c.ticksToLive > m.controller.lead)) return
    if (!fields.every(f => crew.some(c => c.memory.role === 'c' && c.memory.field === f.i &&
        !c.spawning && c.ticksToLive > 50 && c.getActiveBodyparts(CARRY) >= 3))) return
    const drops = sp.room.find(FIND_DROPPED_RESOURCES).filter(p => p.resourceType === RESOURCE_ENERGY)
    // A replacement must be able to collect its first load from its own seat.
    // A controller-wide sum could include a pile on the far side of the room.
    const fed = i => drops.some(p => p.amount >= m.controller.lead + 100 && p.pos.isNearTo(seats[i].p))
    const slot = Array.from({length:Math.min(10,seats.length)},(_,i)=>i)
      .find(i => !workers.some(c => c.memory.slot === i) && fed(i))
    if (slot === undefined) return
    const field = slot % fields.length, key = 'u' + field + '-' + slot
    m.lastHandover = Game.time
    return { body, name:key + '-' + Game.time, memory:{ key, role:'u', field, slot }, scaled:true }
  } catch (_) { return undefined }
}
// Only after V13's normal empty-truck selection. Never redirect a laden truck.
// Keep the donor at its V13 target. One exceptional trip per 30 ticks.
function redirect(sp, c, proposed, candidates, allocation, targetCarry, trucks, piles) {
  try {
    const m = eligible(sp,'redirect')
    if (!m || energy(c) || c.ticksToLive <= 100 || m.lastShift != null && Game.time - m.lastShift < 30) return proposed
    const donor = candidates.find(d => d.f.i === proposed)
    if (!donor || allocation[proposed] < targetCarry(donor.f) || m.fields[proposed].pile >= 350) return proposed
    const to = candidates.find(d => d.f.i !== proposed && m.fields[d.f.i].samples >= 4 &&
      allocation[d.f.i] <= targetCarry(d.f) &&
      !trucks.some(t => t !== c && t.memory.field === d.f.i && !t.memory.out && t.pos.inRangeTo(d.f.bay,2)) &&
      piles.some(p => p.pos.isNearTo(d.f.pos) && p.amount >= 350))
    if (!to) return proposed
    m.lastShift = Game.time
    return to.f.i
  } catch (_) { return proposed }
}
module.exports = { sample, handover, redirect }

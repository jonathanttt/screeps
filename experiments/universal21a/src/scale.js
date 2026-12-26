'use strict'
// V13 fleet sizing for the home economy. Remote crews use a separate budget.
const repeat = (part, n) => Array(n).fill(part)
const costOf = (body) => body.reduce((s, p) => s + BODYPART_COST[p], 0)
const parts = (c, type) => c.body.filter((b) => b.type === type).length
const economy = require('economy')

function targetCarry(f) {
  return Math.min(36, Math.max(6, Math.ceil(((f.delivery * 2 + 6) * 10) / 50)))
}
function minerBody() {
  return [...repeat(WORK, 5), CARRY, ...repeat(MOVE, 2)]
}
function truckBody(cap, emergency) {
  if (emergency || cap < 600) return [...repeat(CARRY, 3), ...repeat(MOVE, 3)]
  return [...repeat(CARRY, 6), ...repeat(MOVE, 6)]
}
function upgraderBody(cap) {
  if (cap >= 700) return [...repeat(WORK, 5), ...repeat(CARRY, 2), ...repeat(MOVE, 2)]
  if (cap >= 650) return [...repeat(WORK, 5), CARRY, ...repeat(MOVE, 2)]
  return [WORK, WORK, CARRY, MOVE]
}

// Check each retirement deadline against a single spawn's schedule. The fourth
// worker in a wave can force an earlier start than the first one alone would.
function nextUpgrader(crew, fields, P, seatCount, cap, forecast) {
  const workers = crew.filter((c) =>
    (c.memory.role === 'u' || c.memory.role === 'w') && (forecast || c.spawning || c.ticksToLive > 35))
  const live = forecast
    ? workers.filter((c) => !c.spawning).sort((a, b) => a.ticksToLive - b.ticksToLive)
    : []
  const body = upgraderBody(cap)
  const build = body.length * CREEP_SPAWN_TIME
  const workPerBody = body.filter((p) => p === WORK).length
  const maxSeats = Math.min(10, seatCount)
  const limit = economy.current()?.workCap
  const target = Number.isFinite(limit) ? Math.max(0, Math.min(limit, maxSeats * workPerBody)) : fields.length * 10
  if (!target) return null
  // An empty 5 WORK / 2 MOVE body needs 2.5 ticks per plain step. The
  // planner's weighted path ends at range 3, so leave room to reach the seat.
  const travel = Math.ceil((P.costs?.[4] || P.steps[4]) * 2.5)
  const lead = Math.min(240, build + travel + 8)
  const spacing = Math.max(build, Math.ceil(costOf(body) / target))
  const work = workers.reduce((n, c) => n + parts(c, WORK), 0)
  const growing = work < target && workers.length < maxSeats
  let future = work,
    left = workers.length,
    dueIn = Infinity
  for (const c of live) {
    future -= parts(c, WORK)
    left--
    // The in-progress birth already counts at every future deadline.
    const needed = Math.min(maxSeats - left, Math.ceil((target - future) / workPerBody))
    if (needed > 0)
      dueIn = Math.min(dueIn, c.ticksToLive - lead - (needed - 1) * spacing)
  }
  const due = dueIn <= 0
  if (Memory.v13eStatus)
    Memory.v13eStatus.succession = forecast ? {
      work, target, lead, spacing, nextExpiry: live[0]?.ticksToLive ?? null,
      dueIn: Number.isFinite(dueIn) ? dueIn : null, due,
    } : { disabled: true }
  if (!growing && !due) return null
  if (!due) {
    // Bootstrap workers are smaller than a senior seat. Respect the remaining
    // WORK allowance even when the old roster is still alive.
    if (economy.current()) {
      const excess = work + workPerBody - target
      if (excess > 0) body.splice(0, excess)
    }
    if (!economy.fund(work, body, costOf(body), travel, Math.min(target, fields.length * 5))) return null
  }

  // Prefer a free seat so the replacement can work immediately. Only reuse
  // an occupied tile on a tight controller when its owner is about to retire.
  const occupied = new Set(workers.map((c) => c.memory.slot))
  let slot = 0
  while (slot < maxSeats && occupied.has(slot)) slot++
  if (slot >= maxSeats) {
    const retiree = live.find((c) => c.ticksToLive <= lead && c.memory.slot < maxSeats &&
      !workers.some((w) => w !== c && w.memory.slot === c.memory.slot))
    if (!retiree) return null
    slot = retiree.memory.slot
  }
  const field = slot % fields.length
  const key = `u${field}-${slot}`
  return {
    body,
    name: `${key}-${Game.time}`,
    memory: { key, role: 'u', field, slot },
    scaled: body.length > 4,
    ...(forecast && (due || !work) ? { urgent: true } : {}),
  }
}
function planSpawn({ crew, sp, order, fields, P, seatCount }) {
  const room = sp.room,
    cap = room.energyCapacityAvailable,
    level = room.controller.level
  // Keep V13range's earlier transition for long controller routes.
  if (level < 3 || cap < (P.steps[4] > 25 ? 650 : 700)) return null
  const minersByField = fields.map(({ i }) =>
    crew.filter((c) => c.memory.role === 'm' && c.memory.field === i),
  )
  const trucksByField = fields.map(({ i }) =>
    crew.filter((c) => c.memory.role === 'c' && c.memory.field === i),
  )
  const homeTrucks = crew.some((c) => c.memory.role === 'c')
  // Bootstrap from 300 even after a complete collapse at high RCL.
  if (!minersByField.some((team) => team.length) && room.energyAvailable < 650) {
    const body = [WORK, WORK, CARRY, MOVE]
    return { body, name: 'm0-0-' + Game.time, memory: { key: 'm0-0', role: 'm', field: 0, slot: 0 } }
  }
  if (!homeTrucks) {
    const body = room.energyAvailable < 300 ? [CARRY, MOVE] : [CARRY, CARRY, CARRY, MOVE, MOVE, MOVE]
    return { body, name: `c0-0-${Game.time}`, memory: { key: 'c0-0', role: 'c', field: 0, slot: 0 } }
  }

  // Pre-spawn a successor while the miner is still productive.
  for (const f of fields) {
    const team = minersByField[f.i],
      body = minerBody()
    const lead = body.length * CREEP_SPAWN_TIME + Math.ceil(f.weight * 1.5) + 20
    const activeWork = team
      .filter((c) => c.spawning || c.ticksToLive > lead)
      .reduce((n, c) => n + parts(c, WORK), 0)
    if (activeWork < 5 && team.length < 2) {
      const slot = team.some((c) => c.memory.slot === 0) ? 1 : 0
      const key = 'm' + f.i + '-' + slot
      return {
        body,
        name: key + '-' + Game.time,
        memory: { key, role: 'm', field: f.i, slot },
        scaled: true,
      }
    }
  }

  // Haulers: size by active CARRY capacity matching actual 10/tick reserved output.
  const forecast = Memory.v13eSuccessionOff !== true
  const fieldDeficit = fields
    .filter((f) => minersByField[f.i].length)
    .map((f) => {
      const lead = 36 + (P.steps?.[f.i] || 20)
      const carryNow = trucksByField[f.i]
        .filter((c) => c.spawning || c.ticksToLive > lead)
        .reduce((n, c) => n + parts(c, CARRY), 0)
      const base = targetCarry(f)
      const desired = require('fleet16').target(sp, P, f, base)
      const goal = economy.carry(sp, f, base, Number.isFinite(desired) && desired > 0 ? desired : base)
      const essential = forecast && carryNow < base / 2
      return { f, carryNow, goal, ratio: carryNow / goal, essential }
    })
    .filter((x) => x.carryNow < x.goal)
    .sort((a, b) => b.essential - a.essential || a.ratio - b.ratio || a.f.i - b.f.i)

  const upgrade = nextUpgrader(crew, fields, P, seatCount, cap, forecast)
  if (upgrade?.urgent && !fieldDeficit[0]?.essential) return upgrade
  if (order?.tower && costOf(order.body) <= cap && !fieldDeficit[0]?.essential) return order
  if (fieldDeficit.length) {
    const { f } = fieldDeficit[0]
    const body = truckBody(cap, false)
    let slot = 0
    const usedSlots = new Set(
      trucksByField[f.i].filter((c) => c.spawning || c.ticksToLive > 45).map((c) => c.memory.slot),
    )
    while (usedSlots.has(slot)) slot++
    const key = `${f.j ? 'r' : ''}c${f.i}-${slot}`
    return {
      body,
      name: `${key}-${Game.time}`,
      memory: { key, role: 'c', field: f.i, slot },
      scaled: body.length > 6,
    }
  }

  // Remaining infra (road paver / mason) before adding more upgraders.
  if (order && costOf(order.body) <= cap) return order

  return upgrade || { idle: true }
}

module.exports = { targetCarry, planSpawn, costOf, parts }

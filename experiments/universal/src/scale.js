'use strict'
// V13 fleet sizing for the home economy. Remote crews use a separate budget.
const repeat = (part, n) => Array(n).fill(part)
const costOf = (body) => body.reduce((s, p) => s + BODYPART_COST[p], 0)
const parts = (c, type) => c.body.filter((b) => b.type === type).length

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
  const fieldDeficit = fields
    .filter((f) => minersByField[f.i].length)
    .map((f) => {
      const lead = 36 + (P.steps?.[f.i] || 20)
      const carryNow = trucksByField[f.i]
        .filter((c) => c.spawning || c.ticksToLive > lead)
        .reduce((n, c) => n + parts(c, CARRY), 0)
      const goal = targetCarry(f)
      return { f, carryNow, goal, ratio: carryNow / goal }
    })
    .filter((x) => x.carryNow < x.goal)
    .sort((a, b) => a.ratio - b.ratio || a.f.i - b.f.i)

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

  // Upgraders: scale to 5-WORK senior seats up to sustainable WORK budget.
  const workers = crew.filter((c) => c.memory.role === 'u' || c.memory.role === 'w')
  const workNow = workers
    .filter((c) => c.spawning || c.ticksToLive > 35)
    .reduce((n, c) => n + parts(c, WORK), 0)
  const maxWork = fields.length * 10
  const maxSeats = Math.min(10, seatCount)
  if (workNow < maxWork && workers.filter((c) => c.spawning || c.ticksToLive > 35).length < maxSeats) {
    const body = upgraderBody(cap)
    const usedSeats = new Set(
      workers.filter((c) => c.spawning || c.ticksToLive > 35).map((c) => c.memory.slot),
    )
    let slot = 0
    while (usedSeats.has(slot) && slot < maxSeats) slot++
    if (slot < maxSeats) {
      const key = `u${slot % fields.length}-${slot}`
      return {
        body,
        name: `${key}-${Game.time}`,
        memory: { key, role: 'u', field: slot % fields.length, slot },
        scaled: body.length > 4,
      }
    }
  }
  return { idle: true }
}

module.exports = { targetCarry, planSpawn, costOf, parts }

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const source = fs.readFileSync(path.join(__dirname, '../src/scale.js'), 'utf8')

function make(ttls = [1300, 1336, 1369, 1399]) {
  const state = {
    Game: { time: 5000 },
    Memory: { v13eStatus: {} },
    CREEP_SPAWN_TIME: 3,
    WORK: 'work', CARRY: 'carry', MOVE: 'move',
    BODYPART_COST: { work: 100, carry: 50, move: 50 },
    module: { exports: {} },
    require(name) {
      assert.equal(name, 'fleet16')
      return { target: (sp, P, f, base) => state.goal ? state.goal(f, base) : base }
    },
  }
  vm.runInNewContext(source, state)
  const creep = (role, field, slot, ticksToLive = 1300) => ({
    memory: { role, field, slot },
    ticksToLive,
    body: Array.from({ length: role === 'c' ? 6 : 5 }, () => ({
      type: role === 'c' ? 'carry' : 'work',
    })),
  })
  const fields = [0, 1].map((i) => ({ i, j: 0, weight: 5, delivery: 8 }))
  const room = { controller: { level: 3 }, energyAvailable: 700, energyCapacityAvailable: 700 }
  const workers = ttls.map((ttl, slot) => creep('u', slot % 2, slot, ttl))
  const args = {
    fields,
    crew: [...fields.flatMap(({ i }) => [creep('m', i, 0), creep('c', i, 0)]), ...workers],
    P: { steps: [5, 5, 0, 0, 7], costs: [5, 5, 0, 0, 7] },
    seatCount: 8,
    sp: { room },
  }
  const plan = () => state.module.exports.planSpawn(args)
  return { state, args, room, workers, plan }
}

test('an expiry wave schedules four successors over separate spawn cycles', () => {
  const { state, args, plan } = make([60, 96, 129, 159])
  assert.equal(plan().idle, true)
  const status = () => state.Memory.v13eStatus.succession
  assert.equal(status().lead, 53)
  assert.equal(status().spacing, 35)
  assert.equal(status().dueIn, 1)
  const starts = []
  for (let t = 1; t <= 250; t++) {
    state.Game.time++
    args.crew = args.crew.filter((c) => {
      if (!c.spawning) return --c.ticksToLive > 0
      if (t === c.complete) { c.spawning = false; c.ticksToLive = 1500 }
      return true
    })
    const order = plan()
    if (order.idle) continue
    assert.equal(order.memory.role, 'u')
    assert.equal(order.urgent, true)
    assert(!args.crew.some((c) => c.memory.role === 'u' && c.memory.slot === order.memory.slot))
    assert.equal(order.body.length, 9)
    starts.push(t)
    args.crew.push({
      memory: order.memory, body: order.body.map((type) => ({ type })),
      spawning: true, complete: t + 27,
    })
  }
  assert.deepEqual(starts, [1, 36, 71, 106])
  assert.equal(status().work, 20)
})

test('healthy roster stays idle, distant controllers get extra travel time', () => {
  const { args, workers, plan } = make([90, 800, 900, 1000])
  assert(plan().idle)
  args.P.costs[4] = 25
  const successor = plan()
  assert.equal(successor.name, 'u0-4-5000')
  assert.equal(successor.memory.key, 'u0-4')
  assert.equal(workers[0].memory.slot, 0)
})

test('a single controller seat never receives duplicate successors', () => {
  const { args, plan } = make([50])
  args.seatCount = 1
  const order = plan()
  assert.equal(order.memory.slot, 0)
  args.crew.push({ memory: order.memory, spawning: true, body: order.body.map((type) => ({ type })) })
  assert(plan().idle)
  args.seatCount = 0
  assert(plan().idle)
})

test('prioritize recovery, miner and essential transport before handover', () => {
  const { room, args, plan } = make([50, 800, 900, 1000])
  args.order = { body: ['work', 'move'], memory: { role: 'd' } }
  assert.equal(plan().memory.role, 'u')
  args.crew = args.crew.filter((c) => c.memory.role !== 'c' || c.memory.field === 1)
  assert.equal(plan().memory.role, 'c')
  args.crew = args.crew.filter((c) => c.memory.role !== 'm')
  assert.equal(plan().memory.role, 'm')
  room.energyAvailable = 300
  const bootstrap = plan()
  assert.equal(bootstrap.memory.role, 'm')
  assert.equal(bootstrap.body.length, 4)
})

test('fleet target changes replenishment without preempting a due handover', () => {
  const { state, workers, plan } = make()
  state.goal = (f, base) => f.i === 0 ? base + 2 : base
  assert.equal(plan().memory.role, 'c')
  workers[0].ticksToLive = 45
  assert.equal(plan().memory.role, 'u')
  workers[0].ticksToLive = 700
  state.goal = () => NaN
  assert(plan().idle)
})

test('preserve bootstrap and the long-controller 650 energy switch', () => {
  const { args, room, plan } = make([])
  room.controller.level = 2
  assert.equal(plan(), null)
  room.controller.level = 3
  room.energyCapacityAvailable = 650
  assert.equal(plan(), null)
  args.P.steps[4] = 26
  const order = plan()
  assert.equal(order.memory.role, 'u')
  assert.equal(order.body.length, 8)
})

test('succession switch restores the 35-tick cut-off, seat reuse and original priorities', () => {
  const { state, workers, args, plan } = make([36, 37, 38, 39])
  state.Memory.v13eSuccessionOff = true
  assert(plan().idle)
  assert(state.Memory.v13eStatus.succession.disabled)
  workers[0].ticksToLive = 35
  const order = plan()
  assert.equal(order.memory.slot, 0)
  assert.equal(order.urgent, undefined)
  args.order = { body: ['work', 'move'], memory: { role: 'd' } }
  assert.equal(plan().memory.role, 'd')
  state.goal = (f, base) => base + 1
  assert.equal(plan().memory.role, 'c')
  state.Memory.v13eSuccessionOff = false
  assert.equal(plan().memory.role, 'u')
})

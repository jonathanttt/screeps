'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const C = require('@screeps/common/lib/constants')
const source = fs.readFileSync(require.resolve('../src/supply'), 'utf8')
function pos(x, y = 10) {
  return {
    x, y,
    getRangeTo(o) { const p = o.pos || o; return Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) },
    inRangeTo(o, r) { return this.getRangeTo(o) <= r },
    isNearTo(o) { return this.inRangeTo(o, 1) },
  }
}
function setup() {
  const Memory = { v13eStatus: {} }
  const context = { ...C, Memory, Game: { time: 490 }, module: {} }
  vm.runInNewContext(source, context)
  const { plan, choose } = context.module.exports
  const room = { name: 'W1N1', controller: { level: 3, pos: pos(18) } }
  const sp = { room, pos: pos(6), spawning: { remainingTime: 25 } }
  const truck = (x, energy) => ({
    room, pos: pos(x), ticksToLive: 500, fatigue: 0, getActiveBodyparts: () => 6,
    memory: { out: true, field: 0 }, store: { energy, getCapacity: () => 300 },
  })
  const trucks = [truck(8, 191), truck(5, 300)]
  const workers = Array.from({ length: 4 }, (_, slot) => ({
    memory: { slot }, store: { energy: 0 }, getActiveBodyparts: () => 5, pos: pos(16),
  }))
  const inputs = {
    sp, workers, trucks, seats: workers.map(() => ({ bay: 0 })), bays: [pos(15)], stores: [],
    need: 300, flows: [{ f: { bay: pos(8) }, team: [{ ticksToLive: 200 }] }],
  }
  return { ...inputs, inputs, plan: () => plan(inputs), choose, Memory }
}
test('four dry workers and 491 home cargo: reserve the nearby 300 while releasing 191', () => {
  const { plan, trucks, Memory } = setup()
  const [first, other] = trucks
  first.memory.out = false
  assert.equal(plan(), first)
  assert.equal(first.memory.dock, 0)
  assert.equal(first.memory.out, true)
  assert.equal(other.memory.dock, undefined)
  const s = Memory.v13eStatus.supply
  assert.equal(s.dry, 4)
  assert.equal(s.work, 20)
  assert.equal(s.funding, 300)
  assert.equal(s.protected, 191)
  assert.equal(s.early, true)
})
test('only current, deliverable cargo can underwrite the full pending spawn bill', () => {
  for (const change of [
    ({ trucks }) => trucks[1].store.energy--,
    ({ trucks }) => { trucks[1].fatigue = 400 },
    ({ trucks }) => { trucks[1].ticksToLive = 3 },
    ({ trucks }) => { trucks[1].memory.out = false },
    ({ trucks }) => { trucks[1].memory.yieldUntil = 491 },
    ({ trucks }) => { trucks[1].room = { name: 'W2N1' } },
    ({ trucks }) => { trucks[0].memory.refill = 'spawn' },
    ({ sp }) => { sp.spawning = null },
    ({ sp }) => { sp.spawning.remainingTime = 3 },
    ({ flows }) => { flows[0].team = [] },
    ({ flows }) => { flows[0].team[0].ticksToLive = 12 },
    ({ workers }) => { workers.length = 0 },
    ({ stores }) => { stores[0] = { amount: 300 } },
  ]) {
    const s = setup()
    change(s)
    assert.equal(s.plan(), undefined, String(change))
  }
})
test('an existing near-station shipment keeps moving without stealing a second truck', () => {
  const s = setup()
  s.trucks[0].memory.dock = 0
  s.trucks[0].pos = pos(13)
  s.sp.spawning.remainingTime = 2
  assert.equal(s.plan(), s.trucks[0])
  assert.equal(s.trucks[1].memory.dock, undefined)
  s.trucks[0].store.energy = 0
  assert.equal(s.plan(), undefined)
})
test('partial trips wait for a real half load, available workers and an unstocked bay', () => {
  const s = setup()
  s.inputs.need = 0
  s.trucks[0].memory.out = false
  s.trucks[0].store.energy = 149
  assert.equal(s.plan(), undefined)
  s.trucks[0].store.energy++
  s.stores[0] = { amount: 50 }
  assert.equal(s.plan(), undefined)
  s.stores[0].amount = 0
  s.trucks[1].memory.dock = 0
  assert.equal(s.plan(), undefined)
  s.trucks[1].store.energy = 0
  assert.equal(s.plan(), s.trucks[0])
})
test('only spare home vehicles switch for an accessible backlog without a dock queue', () => {
  const { choose } = setup()
  const flows = [0, 1].map((i) => ({ f: { i }, goal: 12, src: { energy: 100 }, stored: 0 }))
  const lines = [{ pile: 0, waiting: 0 }, { pile: 1000, waiting: 1 }]
  const rank = (d) => d.f.i * 0.35
  const select = (a, b) => choose(flows, rank, [a, b], 0, 6, lines)
  assert.equal(select(12, 12), 1)
  assert.equal(select(6, 12), 0)
  assert.equal(select(12, 18), 0)
  lines[1].waiting++
  assert.equal(select(12, 12), 0)
  lines[1].waiting = 0
  lines[1].pile = 300
  assert.equal(select(12, 12), 0)
  assert.equal(choose(flows.slice(1), rank, [0, 0], 0, 6, lines), 1)
})

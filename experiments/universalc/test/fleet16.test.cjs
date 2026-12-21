'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const code = fs.readFileSync(require.resolve('../src/fleet16'), 'utf8')

function pos(x, y) {
  return {
    x, y,
    inRangeTo(p, d) { return Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= d },
    isNearTo(p) { return this.inRangeTo(p, 1) },
  }
}

function setup() {
  const room = { name: 'W1N1', controller: { level: 3 }, energyCapacityAvailable: 700 }
  const sp = { room, spawning: { name: 'busy' } }
  const P = { steps: [5, 9, 0, 0, 13] }
  const env = { module: {}, Game: { time: 1000 }, Memory: { v13e: { since: 7 } }, WORK: 'work' }
  vm.runInNewContext(code, env)
  const fleet = env.module.exports
  const flows = [0, 1].map((i) => ({
    f: { i, j: 0, pos: pos(10 + 20 * i, 4), bay: pos(10 + 20 * i, 6) },
    team: [{ pos: pos(10 + 20 * i, 5), getActiveBodyparts: () => 5 }],
    src: { energy: 3000 },
  }))
  const trucks = []
  const wait = (field, out = false) => trucks.push({ memory: { field, out }, pos: flows[field].f.bay })
  const piles = [{ pos: pos(10, 5), amount: 600 }]
  function step(n, rate = 10) {
    for (let i = 0; i < n; i++) {
      env.Game.time++
      for (const d of flows) d.src.energy = d.src.energy ? d.src.energy - rate : 3000
      fleet.observe(sp, P, flows, piles, trucks)
    }
  }
  const goal = (i, base = 12) => fleet.target(sp, P, flows[i].f, base)
  const row = (i) => env.Memory.v13e.fleet16.lines[i]
  return { sp, P, env, fleet, flows, piles, trucks, wait, step, goal, row }
}

test('RCL 3 adjusts independent lines while the spawn is busy, one vote per tick', () => {
  const { sp, P, env, fleet, flows, piles, trucks, wait, step, goal, row } = setup()
  wait(0)
  wait(0, true)
  wait(1)
  wait(1)
  step(99)
  fleet.observe(sp, P, flows, piles, trucks)
  assert.equal(goal(0), 12)
  assert.equal(row(0).samples, 99)
  step(1)
  assert.equal(goal(0), 14)
  assert.equal(row(0).last.reason, 'backlog')
  assert.equal(row(0).last.rate, 9.9)
  assert.equal(goal(1), 10)
  assert.equal(row(1).last.reason, 'queue')
  assert.equal(row(1).last.queued, 1)
  step(400)
  assert.equal(goal(0), 18)
  assert.equal(goal(1), 10)
  assert.equal(goal(0, 35), 36)
  assert.equal(goal(1, 6), 6)
  assert.equal(env.Memory.v13e.since, 7)
  assert.equal(trucks[1].memory.out, true)
})

test('transient piles, inaccessible stock, blocked docks and missing miners do not grow the fleet', () => {
  const { flows, piles, wait, step, goal, row } = setup()
  piles[0].amount = 5000
  step(10)
  piles[0].pos = pos(10, 3)
  step(90)
  assert.equal(goal(0), 12)
  assert.equal(row(0).pile, 0)
  piles[0].pos = pos(10, 5)
  step(100, 0)
  assert.equal(goal(0), 12)
  flows[0].team.length = 0
  step(100)
  assert.equal(goal(0), 12)
  wait(0)
  wait(0)
  step(100)
  assert.equal(row(0).last.reason, 'blocked')
  assert.equal(goal(0), 12)
})

test('reverts to distance target at low RCL, on pause, reroute, and rollback', () => {
  const { sp, env, flows, step, goal, row } = setup()
  sp.room.controller.level = 2
  step(100)
  assert.equal(goal(0), 12)
  assert.equal(env.Memory.v13e.fleet16, undefined)
  sp.room.controller.level = 3
  sp.room.energyCapacityAvailable = 650
  step(100)
  assert.equal(goal(0), 12)
  sp.room.energyCapacityAvailable = 700
  step(100)
  assert.equal(goal(0), 14)
  env.Game.time += 10
  assert.equal(goal(0), 12)
  step(100)
  assert.equal(goal(0), 14)
  flows[0].f.bay = pos(11, 6)
  step(1)
  assert.equal(row(0).samples, 1)
  assert.equal(goal(0), 12)
  step(99)
  assert.equal(goal(0), 14)
  env.Memory.v13eFleetOff = true
  assert.equal(goal(0), 12)
  step(1)
  assert.equal(env.Memory.v13e.fleet16, undefined)
})

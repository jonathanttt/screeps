const test = require('node:test')
const assert = require('node:assert/strict')
const {simulate, evaluate} = require('../docs/economy.js')

function base(near = 2) {
  return {level: 1, ticks: 5000, near, roles: {
    harvester: {count: 2, body: [1,1,1]},
    miner: {count: 5, body: [2,0,1]},
    carrier: {count: 3, body: [0,2,2]},
    builder: {count: 2, body: [1,1,1]},
    upgrader: {count: 3, body: [1,1,1]}
  }}
}

function check(config) {
  const result = simulate(config)
  const {frames, totals} = result
  assert.equal(frames[0].tick, 0)
  assert.equal(frames.length, Math.ceil(config.ticks / 5) + 1)
  assert.equal(totals.tick, config.ticks)
  const {units, ...last} = frames.at(-1)
  assert.deepEqual(last, totals)
  const quotas = [config.near, config.roles.miner.count - config.near]
  for (const f of frames) {
    let energy = f.bank + f.buffer + f.loss + f.build + f.upgrades + f.spent
    assert(f.bank >= 0 && f.bank <= f.capacity)
    assert(f.buffer >= 0 && f.buffer <= 2000)
    assert.equal(f.harvested, f.sources[0].harvested + f.sources[1].harvested)
    assert(f.delivered <= f.harvested)
    for (const u of f.units) {
      assert(u.load >= 0 && u.load <= config.roles[u.role].body[1] * 50)
      assert(u.ttl > 0 && u.position >= 0 && u.position <= 1)
      energy += u.load
    }
    for (const [i, s] of f.sources.entries()) {
      const assigned = f.units.filter(u => u.role === 'miner' && u.route === i)
      assert.equal(assigned.length, s.assigned)
      assert.equal(assigned.filter(u => u.position === 1).length, s.present)
      assert(s.assigned <= quotas[i] && s.energy >= 0 && s.energy <= 3000 && s.pile >= 0)
      energy += s.pile
    }
    assert.equal(energy, frames[0].bank + f.harvested + f.passive, 'Energy balance at tick ' + f.tick)
  }
  return result
}

test('plain map: standing assignments, energy conservation and recovery after expiration', () => {
  const [all, two, three] = [5,2,3].map(n => check(base(n)))
  assert.equal(all.totals.sources[1].harvested, 0)
  for (const split of [two, three]) {
    assert(split.totals.harvested > 1.5 * all.totals.harvested)
    assert(split.totals.upgrades > 0 && split.totals.extensions > 0)
    assert(split.frames.at(-1).units.some(u => u.id > 30))
  }
  assert.deepEqual(simulate(base()), two)
})

test('spawn cost, movement fatigue, source regeneration, decay, TTL and capacity', () => {
  const c = base(1)
  for (const j of Object.values(c.roles)) j.count = 0
  c.roles.miner = {count: 1, body: [5,0,1]}
  assert.equal(check(c).totals.spent, 0)
  c.level = 2
  const {frames, totals} = check(c)
  assert.equal(frames[0].bank, 550)
  assert.equal(frames[1].spawnLeft, 13)
  assert.equal(frames[1].bank, 5)
  assert.equal(frames[9].harvested, 0)
  assert.equal(frames[10].harvested, 10)
  assert.equal(frames[10].sources[0].pile, 9)
  assert.equal(frames[70].sources[0].energy, 2990)
  assert(totals.loss > 0)
  assert.equal(totals.delivered, 0)
  c.roles.miner.body = [5,0,5]
  c.level = 3
  assert(check(c).frames[9].harvested > 0)
})

test('each occupied mining tile decays separately and a carrier picks from only one tile', () => {
  const c = base(2)
  for (const job of Object.values(c.roles)) job.count = 0
  c.level = 2
  c.ticks = 500
  c.roles.miner = {count: 2, body: [2,0,1]}
  const f = check(c).frames.find(frame => frame.tick === 100)
  // Both produce 4/tick into their own tile. Through T100 neither pile is
  // exhausted or has exceeded 1,000, so each loses exactly one per tick.
  assert.equal(f.sources[0].present, 2)
  assert.equal(f.harvested, 4 * (78 + 69))
  assert.equal(f.loss, 78 + 69)
  assert.equal(f.sources[0].pile, 3 * (78 + 69))

  c.level = 8
  c.roles.miner.body = [1,0,1]
  c.roles.carrier = {count: 1, body: [0,6,1]}
  const {frames} = check(c)
  const before = frames.find(frame => frame.tick === 45)
  const after = frames.find(frame => frame.tick === 50)
  const load = after.units.find(unit => unit.role === 'carrier').load
  // Even a 300-capacity hauler cannot clear both piles with one action.
  assert(before.sources[0].pile > 0 && before.sources[0].pile < 300)
  assert(load > 0 && load < before.sources[0].pile)
})

test('excess deliveries near the spawn decay, while stored spawn energy stays intact', () => {
  const c = base(0)
  c.ticks = 500
  for (const job of Object.values(c.roles)) job.count = 0
  c.roles.harvester.count = 1
  const {frames} = check(c)
  const i = frames.findIndex(f => f.buffer > 5)
  assert(i >= 0)
  const a = frames[i], b = frames[i+1]
  assert.equal(b.bank, 300)
  assert.equal(b.delivered, a.delivered)
  assert.equal(b.buffer, a.buffer - 5)
  assert.equal(b.loss, a.loss + 5)
})

test('fixed historical 4/4 team tracks the measured single-room server run', () => {
  // Keep the recipe fixed rather than selecting a new search winner. These
  // references are measurements from the port, not general prediction bounds.
  const c = base(4)
  c.ticks = 10000
  c.roles.miner.count = 8
  c.roles.carrier.count = 4
  c.roles.harvester.count = c.roles.builder.count = 0
  c.roles.upgrader = {count: 16, body: [2,1,1]}
  const near = (actual, measured) => assert(Math.abs(actual - measured) <= measured * 0.1,
    actual + ' deviates from ' + measured + ' by more than 10%')
  const result = check(c)
  near(result.milestones.find(m => m.text === '升至 RCL 3').tick, 6033)
  const f = simulate({...c, ticks:4177}).totals
  near(f.harvested, 76212)
  near(f.upgrades, 28490)
  near(f.loss, 25743)
  near(result.frames.find(f => f.tick === 5000).upgrades, 37114)
})

test('20k ticks, empty spawn queue, partial final frame, advanced parts', () => {
  const c = base(0)
  for (const j of Object.values(c.roles)) {j.count = 0; j.body = [0,0,0]}
  c.ticks = 20000
  assert.equal(check(c).totals.harvested, 0)
  c.level = 8
  c.ticks = 1503
  c.roles.miner = {count: 1, body: [2,0,1,1,1,1,1,1]}
  const {frames} = check(c)
  assert.equal(frames[1].spent, 250+80+150+10+250+600)
  assert.equal(frames[5].units[0].ttl, 599)
  assert.equal(frames.at(-1).units[0].id, 3)
})

test('invalid body, split, and range rejected before starting', () => {
  assert.throws(() => simulate(base(6)))
  assert.throws(() => simulate({...base(),ticks: 10000000}))
  const c = base()
  c.roles.upgrader.body = [1,1,0]
  assert.throws(() => simulate(c), /MOVE/)
  c.roles.upgrader.body = [1,1,49]
  assert.throws(() => simulate(c))
})

test('RCL scores stop at the first winning tick, even between replay frames', () => {
  const c = base()
  c.ticks = 20000
  c.roles.upgrader.count = 6
  const full = simulate(c)
  for (const goal of [2, 3]) {
    const hit = full.milestones.find(m => m.text === '升至 RCL ' + goal).tick
    const {upgrades, harvested, level} = simulate({...c, ticks: hit}).totals
    assert.equal(level, goal)
    assert.deepEqual(evaluate(c, goal), {hit, upgrades, harvested, level})
    assert.equal(evaluate({...c, ticks: hit}, goal).hit, hit)
    assert.equal(evaluate({...c, ticks: hit - 1}, goal).hit, null)
  }
})

test('unreached RCL and resource goals score the entire horizon without replay data', () => {
  const c = base()
  c.ticks = 5001
  const {upgrades, harvested, level} = simulate(c).totals
  assert.equal(level, 2)
  for (const goal of [3, 'upgrade', 'harvest']) {
    assert.deepEqual(evaluate(c, goal), {hit: null, upgrades, harvested, level})
  }
  for (const goal of [undefined, null, 1, 4, '2', 'invalid']) {
    assert.throws(() => evaluate(c, goal))
  }
  assert.throws(() => evaluate({...c, level: 2}, 2))
  assert.throws(() => evaluate({...c, level: 8}, 3))
})

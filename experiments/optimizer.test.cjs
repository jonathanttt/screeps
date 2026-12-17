const test = require('node:test')
const assert = require('node:assert/strict')
const {search} = require('../docs/search-worker.js')
const {simulate} = require('../docs/economy.js')

function start(level = 1, ticks = 10000) {
  const role = (count, w, c, m) => ({count, body:[w,c,m,0,0,0,0,0]})
  return {level, ticks, near:2, roles:{
    harvester:role(2,1,1,1), miner:role(5,2,0,1), carrier:role(3,0,2,2),
    builder:role(2,1,1,1), upgrader:role(3,1,1,1)
  }}
}

test('default searches match the published RCL 3 results and full replays', () => {
  const config = start()
  for (const [budget, expected] of [[120,5664],[500,5134]]) {
    const progress = []
    const {rows, baseline, hits} = search({config, goal:3, budget}, p => progress.push(p))
    assert.deepEqual(config, start())
    assert.deepEqual(baseline.config, config)
    assert.equal(baseline.hit, null)
    assert.equal(rows.length, budget)
    assert.equal(progress.at(-1).count, budget)
    assert.equal(progress.at(-1).best, rows[0])
    assert.equal(hits, rows.filter(r => r.hit !== null).length)
    assert.equal(new Set(rows.map(r => JSON.stringify(r.config))).size, budget)
    assert.equal(rows[0].hit, expected)
    for (const [i,row] of rows.entries()) {
      assert.equal(row.config.level, config.level)
      assert.equal(row.config.ticks, config.ticks)
      if (i) assert.ok((rows[i-1].hit ?? Infinity) <= (row.hit ?? Infinity))
    }
    const replay = simulate(rows[0].config)
    assert.equal(replay.milestones.find(m => m.text === '升至 RCL 3').tick, expected)
  }
})

test('misses are ranked by progress and repeat with a fixed seed', () => {
  const args = {config:start(1,500), goal:3, budget:40}
  const report = search(args)
  assert.equal(report.hits, 0)
  assert.deepEqual(report, search(args))
  report.rows.forEach((r,i,a) => {
    assert.equal(r.hit, null)
    if (i) assert.ok(a[i-1].upgrades >= r.upgrades)
  })
})

test('other goals, disabled roles and initial levels', () => {
  for (const [level,goal] of [[1,2],[2,3],[3,'harvest'],[8,'upgrade']]) {
    const config = start(level,goal===3 ? 10000 : 1500)
    config.roles.builder = {count:0,body:Array(8).fill(0)}
    const {rows} = search({config,goal,budget:40})
    const top = rows[0]
    const {milestones,totals} = simulate(top.config)
    if (typeof goal === 'number') {
      assert.equal(milestones.find(m => m.text === '升至 RCL ' + goal).tick, top.hit)
    } else {
      const key = goal === 'harvest' ? 'harvested' : 'upgrades'
      assert.equal(top[key], Math.max(...rows.map(r => r[key])))
      assert.equal(top[key], totals[key])
    }
  }
  assert.throws(() => search({config:start(3),goal:3,budget:40}))
  assert.throws(() => search({config:start(),goal:3,budget:0}))
})

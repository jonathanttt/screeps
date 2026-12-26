'use strict'
// node engine-verify.cjs ./dist-expansion engine-checks/expansion-xxxxxx engine-checks/single-xxxxxx
// Verify that recorded milestones belong to the exact build under review.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const [dest, ...runs] = process.argv.slice(2)
assert(dest && runs.length, 'Pass a build directory and one or more run directories')
const read = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
const sha = (body) => crypto.createHash('sha256').update(body).digest('hex')
const manifest = read(dest, 'build.json')
const expected = Object.fromEntries(
  fs
    .readdirSync(dest)
    .filter((n) => n.endsWith('.js'))
    .sort()
    .map((n) => [n.slice(0, -3), fs.readFileSync(path.join(dest, n), 'utf8')]),
)
assert.equal(sha(JSON.stringify(expected)), manifest.transport, 'Build differs from manifest')
for (const dir of runs) {
  const r = read(dir, 'result.json')
  const { stats: s, first: f, mode } = r
  assert.deepEqual(r.errors, [])
  assert.equal(r.home, manifest.home)
  assert.equal(r.shard, manifest.shard)
  assert.equal(s.tick, r.count)
  assert.equal(s.version, manifest.version)
  assert.deepEqual(read(dir, 'tested-code.json'), expected, 'Tested code differs from the build')
  for (const [name, body] of Object.entries(expected)) assert.equal(r.modules[name], sha(body))
  assert(
    s.mines.every((x) => x > 0) && s.homeHarvest > 0 && s.baseDelivery > 0 && s.upgrade > 0,
    'Incomplete home economy',
  )
  assert(
    f.scout && r.visits[r.rival]?.scout && Object.keys(r.visits[r.rival]).length === 1,
    'No evidence of safe scouting',
  )
  if (mode === 'expansion') {
    assert(
      r.visits[r.safe]?.scout && r.visits[r.safe]?.rm && r.visits[r.safe]?.rc && r.visits[r.safe]?.rv,
    )
    assert(
      f.remoteHarvest < f.remoteReturned &&
        f.remoteReturned <= f.remoteDelivered &&
        f.remoteDelivered < f.reserved,
    )
    assert(
      s.remoteHarvest >= s.remoteReturned &&
        s.remoteReturned >= s.remoteDelivered &&
        s.remoteDelivered > 0,
    )
    assert(s.reservedTicks > 0)
  } else if (mode === 'single') {
    assert.equal(s.mines.length, 1)
    assert(f.rcl2 && f.extension && s.roles.m > 0 && s.roles.c > 0 && s.roles.u > 0)
  } else {
    assert.equal(mode, 'handover')
    assert.equal(r.handover.to, s.version)
    assert.notEqual(r.handover.from, r.handover.to)
    assert(r.handover.legacy > 0 && r.handover.legacy === r.handover.retained)
    assert(f.legacyHarvest >= r.handover.tick && f.rcl2 && f.extension)
  }
  console.log('Passed', mode, s.tick, s.version, dir)
}

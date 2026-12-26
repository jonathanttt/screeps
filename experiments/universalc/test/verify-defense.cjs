'use strict'
// Engine outputs are generated on demand, not required by the unit suite.
if (process.env.NODE_TEST_CONTEXT) return
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const dir = path.dirname(__dirname)
const {manifest, modules} = require('../build.cjs').compile('E53N17')
for (const [name, code] of Object.entries(modules))
  assert.equal(fs.readFileSync(path.join(dir,'dist-wartime',name+'.js'),'utf8'),code,name)
const summary = { build:manifest.version, home:manifest.home, scenarios:{} }
for (const mode of ['defense','safe','north','south']) {
  const r = require('../'+mode+'-defense-result.json')
  assert.equal(r.build,manifest.version)
  assert.equal(r.mode,mode)
  assert.deepEqual(r.errors,[])
  const record = summary.scenarios[mode] = { engine:r.engine, snapshot:r.snapshot, rooms:r.rooms }
  if (r.battle) {
    const b = r.battle
    if (mode==='safe') {
      assert.equal(b.request,b.attack)
      assert(b.protected && b.towers.length===0)
    } else {
      assert(b.firstSite < b.firstTower && b.firstTower < b.secondTower && b.secondTower < b.attack)
      assert(b.attackerSeen && (b.killConfirmed || b.killed) && b.attackerGone && b.restored)
      assert(!b.protected && b.shots && b.transferred >= 500 + b.shots * 10)
      assert.equal(b.losses,0)
    }
    // The first runner recorded the last tick the tombstone was still visible.
    // Only use it to confirm death. attackerGone records the first absent tick.
    const {killed,...battle}=b
    if(killed) battle.killConfirmed=true
    Object.assign(record,{battle,frames:r.frames})
  } else {
    const total = kind=>r.events.filter(e=>e.kind===kind).reduce((n,e)=>n+(e.amount??e.energy),0)
    assert(r.first.destination && r.first.destination < r.first.unload)
    assert(r.delivered>0 && r.delivered===total('engine-transfer') && r.delivered===total('unload'))
    assert(r.frames.some(f=>f.cargo.some(c=>c.role==='rc' && c.room===r.dest && c.energy>0)))
    Object.assign(record,{dest:r.dest,first:r.first,delivered:r.delivered,events:r.events})
  }
}
fs.writeFileSync(path.join(dir,'defense-evidence.json'),JSON.stringify(summary,null,2)+'\n')
console.log(summary.build, 'verified',Object.keys(summary.scenarios))

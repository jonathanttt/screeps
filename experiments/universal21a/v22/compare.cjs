'use strict'
// Report only paired observations at a shared horizon. A short run is never
// substituted for a 70k game. Works offline from any checkout of gh-pages.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const zlib = require('node:zlib')
const protocol = require('./protocol.json')
const labels = ['V22', 'O', 'P', 'Counter+', 'V10']
const mean = (xs, fn) => xs.reduce((s, x) => s + fn(x), 0) / xs.length
const round = x => Math.round(100 * x) / 100

function aggregate(matches, tick) {
  const cases = []
  for (const map of protocol.maps) {
    const group = {}
    for (const m of matches.filter(m => m.seed === map.seed)) {
      assert(protocol.variants.includes(m.variant))
      assert.equal(m.rotation, map.rotation)
      assert.equal(m.terrain, map.terrain)
      assert.equal(m.program, map.programs[m.variant][m.roles[0]])
      if (m.n < tick || !m.checkpoints[tick] || (tick === protocol.ticks && !m.complete)) continue
      assert(!group[m.variant], 'duplicate map')
      const entry = i => ({...m.checkpoints[tick][i], rcl5:m.rcl5[i] && m.rcl5[i]<=tick ? m.rcl5[i] : null})
      group[m.variant] = entry(0)
      if (m.variant === 'V22') {
        group['Counter+'] = entry(2)
        group.V10 = entry(1)
      }
    }
    if (labels.every(k => group[k])) cases.push({seed:map.seed, ...group})
  }
  if (!cases.length) return null
  const rows = labels.map(player => {
    const a = cases.map(row => row[player])
    const row = {player}
    for (const k of ['score','long','rate','busy','regions','delivered','spawn','military','losses','upgrades','liquid','storage']) {
      row[k] = a.every(v => Number.isFinite(v[k])) ? round(mean(a, v => v[k])) : null
    }
    row.rcl5 = a.filter(v => v.rcl5).length
    row.stored = a.filter(v => v.storage>0).length
    return row
  })
  const paired = labels.slice(1).map((player, i) => {
    const diff = cases.map(r => r.V22.score - r[player].score).sort((a,b)=>a-b)
    return {player, wins:diff.filter(d=>d>0).length, ties:diff.filter(d=>d===0).length,
      medianGap:(diff[Math.floor((diff.length-1)/2)] + diff[Math.floor(diff.length/2)])/2,
      meanPct:round(100*(rows[0].score/rows[i+1].score-1)),
      higherIncome:tick<20000 ? null : cases.filter(r=>r.V22.long>r[player].long).length}
  })
  const dual = cases.filter(r=>r.V22.score*5>=r.V10.score*6 && r.V22.score>r['Counter+'].score).length
  return {tick,maps:cases.map(r=>r.seed),rows,paired,dual}
}

function read(dir) {
  const matches = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'))).matches
  for (const r of matches) {
    assert.equal(r.file, r.variant+'-'+r.seed+'.bin')
    const buf = fs.readFileSync(path.join(dir,r.file))
    assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),r.sha)
    const scene = JSON.parse(zlib.gunzipSync(buf))
    assert.equal(scene.seed,r.seed)
    assert.equal(scene.frames.at(-1).tick,r.n)
    assert.equal(r.complete,r.n===protocol.ticks)
    const frames = new Map(scene.frames.map(f=>[f.tick,f]))
    for(const [t,values] of Object.entries(r.checkpoints)) {
      assert.deepEqual(values, r.roles.map(i=>frames.get(+t).obs[i]))
    }
  }
  return matches
}
if (require.main === module) {
  const matches = read(process.argv[2])
  const summary = [1000,5000,10000,20000,40000,50000,60000,70000].map(t=>aggregate(matches,t)).filter(Boolean)
  const end = summary.at(-1)
  if (process.argv.includes('--final')) {
    assert(end && end.tick===70000 && end.maps.length===10 && matches.length===30)
    fs.writeFileSync(path.join(__dirname,'summary.json'),JSON.stringify(summary,null,2)+'\n')
  }
  if(end) {
    console.log('Paired checkpoint',end.tick,end.maps,'dual',end.dual)
    console.table(end.rows)
    console.table(end.paired)
  } else console.log('Waiting for paired data')
}
module.exports = {aggregate, read}

'use strict'
// Rebuild the report from the per-run traces. Refuse mixed builds or windows.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { compile } = require('../build.cjs')
const builds = {B: require('../../universalb/build.cjs').compile('E53N17').manifest.version,
  C: compile('E53N17').manifest.version}
const limit = 1800
const pairs = []
for (const stage of ['partial','none','ready']) for (const protection of ['locked','available']) {
  const pair = { stage, protection }
  for (const variant of ['B','C']) {
    const label = [variant, stage, protection, limit].join('-')
    const run = require('./results/' + label + '.json')
    for (const [key,val] of Object.entries({limit,stage,protection,variant,build:builds[variant],attackSnapshot:85004581}))
      assert.equal(run[key], val, label + ' ' + key)
    const {summary:s, frames, dead, spawn} = run
    assert.equal(frames.at(-1).t, limit)
    assert.equal(frames[0].enemies, 2)
    assert.equal(s.initialPool, 700)
    assert.equal(s.initialCrew+spawn.length,s.finalCrew+s.losses+s.natural)
    assert.equal(s.losses,dead.length)
    assert.equal(s.cost,dead.reduce((a,x)=>a+x.cost,0))
    assert.equal(s.exposedSpend,spawn.filter(x=>x.danger).reduce((a,x)=>a+x.cost,0))
    assert.equal(s.totalSpawn,spawn.reduce((a,x)=>a+x.cost,0))
    if (variant==='C') assert.equal(s.exposedSpend,0,label+' spawned during danger')
    if (protection==='locked') assert.equal(s.safe,null)
    for (const key of ['harvest','delivery','upgrade']) {
      const delta=s[key+'After']
      s[key+'Tick']=delta==null || s.secure==null ? null : s.secure+delta
      assert(s[key+'Tick']==null || s[key+'Tick']<=limit)
    }
    pair[variant]={summary:s,frames,dead,spawn}
    if (pair.engine) assert.equal(run.engine,pair.engine)
    pair.engine=run.engine
  }
  for (const key of ['initialPool','initialCrew','initialCivilian'])
    assert.equal(pair.B.summary[key],pair.C.summary[key])
  pairs.push(pair)
}
const restart = {stage:'restart',protection:'locked'}
for (const variant of ['B','C']) {
  const run = require('./results/'+variant+'-restart-locked-'+limit+'.json')
  assert.equal(run.build,builds[variant])
  assert.equal(run.variant,variant)
  assert.equal(run.stage,'restart')
  assert.equal(run.engine,pairs[0].engine)
  assert.equal(run.frames.at(-1).t,limit)
  const {summary:s,spawn} = run
  assert.equal(s.initialPool,300)
  assert.equal(s.initialCrew,0)
  assert.equal(s.secure,1)
  assert.equal(spawn.length,s.finalCrew+s.losses+s.natural)
  assert.equal(spawn[0].cost,300)
  assert.match(spawn[0].name,/^v13e-m/)
  assert.match(spawn[1].name,/^v13e-c/)
  for(const key of ['harvest','delivery','upgrade']){
    assert(s[key+'After']>0)
    s[key+'Tick']=s.secure+s[key+'After']
  }
  restart[variant]={summary:s,spawn}
}
const data = { builds, limit, pairs, restart }
const template = fs.readFileSync(path.join(__dirname,'report-template.html'),'utf8')
const payload = JSON.stringify(data).replaceAll('<','\\u003c')
assert(template.includes('__PAYLOAD__'))
fs.writeFileSync(path.join(__dirname,'comparison.html'),template.replace('__PAYLOAD__',()=>payload))
const cols = ['initialCrew','losses','cost','safe','secure','clear','paused','dangerMinPool','exposedSpend','exposedLostCost','evacuated','back','harvestTick','deliveryTick','upgradeTick','maxEmpty','progress','harvest','totalSpawn','finalPool','finalCrew','finalTowers','site']
const rows = [['stage','protection','version','limit',...cols]]
for (const p of [...pairs,restart]) for (const v of ['B','C'])
  rows.push([p.stage,p.protection,builds[v],limit,...cols.map(k=>p[v].summary[k] ?? '')])
fs.writeFileSync(path.join(__dirname,'comparison.csv'),rows.map(r=>r.join(',')).join('\n')+'\n')
console.log('Verified',rows.length-1,'runs',builds)

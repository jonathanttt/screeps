'use strict'
const test=require('node:test')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const read=name=>fs.readFileSync(path.resolve(__dirname,'../../docs',name),'utf8')
const report=JSON.parse(read('v8-long.js').replace(/^window\.V8LONG=/,''))
test('RCL5 production runs share the short-run opening and differ only in retirement cutoff',()=>{
  require('./verify-long.cjs').verify(report)
  const [keys,...rows]=read('v8-results.csv').trim().split(/\r?\n/).map(l=>l.split(','))
  for(const r of report.runs){
    const row=rows.find(s=>s[0]===r.id)
    assert.equal(r.milestones.rcl3,+row[keys.indexOf('rcl3')])
    assert.equal(r.samples.find(s=>s.tick===2000).upgrades,+row[keys.indexOf('upgrades2000')])
    assert.equal(r.samples.at(-1).level,5)
  }
})
test('every long-run sample and source hash is available in the CSV',()=>{
  const lines=read('v8-long.csv').trim().split(/\r?\n/)
  let i=1
  for(const r of [...report.runs,...report.originals])for(const s of r.samples)
    assert.equal(lines[i++],[r.id,r.seed,r.id==='f31'?'':r.retireAt||10000,s.tick,s.level,s.upgrades,s.progress,s.home,s.east,r.hash].join(','))
  assert.equal(lines.length,i)
})

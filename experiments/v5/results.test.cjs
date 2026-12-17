'use strict'
const {test}=require('node:test')
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs')
const plans=require('./plans.json')
const read=file=>fs.readFileSync(require('node:path').resolve(__dirname,'../../docs/',file),'utf8')
const {runs}=JSON.parse(read('v5-data.js').slice('window.V5DATA='.length))
const [head,...lines]=read('v5-results.csv').trim().split(/\r?\n/)
const keys=head.split(',')
const rows=lines.map(s=>Object.fromEntries(s.split(',').map((v,j)=>[keys[j],v])))
const find=id=>runs.find(r=>r.id===id)
test('every replay matches the engine modules, samples and CSV',()=>{
  for(const entries of [plans,runs,rows]){
    assert.equal(entries.length,41)
    assert.equal(new Set(entries.map(r=>r.id)).size,41)
  }
  for(const p of plans){
    const row=rows.find(r=>r.id===p.id)
    const run=find(p.id),s=run.stats,f=run.frames.at(-1)
    assert.equal(row.sha256,crypto.createHash('sha256').update(JSON.stringify(modules(p))).digest('hex'))
    assert.equal(s.errors,0)
    assert.equal(s.tick,+row.rcl3)
    assert.equal(s.tick,run.milestones.rcl3)
    assert.equal(s.tick,f.tick)
    assert.equal(f.rcl,3)
    assert.equal(f.upgrades,45200+f.progress)
    assert.equal(s.harvested+s.passive+300,s.bank+s.upgrades+s.loss+s.buried+s.carried+s.pile+s.spent)
    let prev
    for(const sample of run.frames){
      if(prev)for(const k of ['tick','upgrades','harvested','vacant','hungry','born'])assert(sample[k]>=prev[k])
      prev=sample
    }
    for(const k of ['vacant','hungry','upgrades'])assert.equal(run.frames.find(f=>f.tick===2500)[k],+row[k+'2500'])
  }
})
test('S2 is unchanged and the matched control differs only in the leads',()=>{
  const s2=plans.find(p=>p.id==='s2')
  assert.deepEqual(s2.plan,require('../v4/sprint.json')[1].plan)
  assert.equal(find('s2').milestones.rcl3,3063)
  assert.equal(find('s2').sameTick[2991].upgrades,43778)
  for(const r of runs)for(const t of [r.milestones.rcl2,r.milestones.rcl3]){
    const ref=find('s2')
    if(t<=ref.stats.tick)assert(ref.sameTick[t]?.tick===t||ref.frames.some(f=>f.tick===t))
  }
  const {plan:a,strategy}=plans.find(p=>p.id==='m1')
  const b=plans.find(p=>p.id==='m2')
  assert.equal(strategy,b.strategy)
  assert.deepEqual({...a,leadM:50,leadC:45},b.plan)
  assert.equal(find('m1').milestones.rcl3,3003)
  assert.equal(find('m2').milestones.rcl3,2991)
})
test('under 3000 and T2500 rankings use measured data',()=>{
  const v5=rows.filter(r=>r.id!=='s2')
  assert.equal(v5.filter(r=>+r.rcl3<3000).length,12)
  assert.equal(Math.min(...v5.map(r=>+r.rcl3)),2991)
  assert.deepEqual(v5.filter(r=>+r.rcl3===2991).map(r=>r.id).sort(),['m2','m4','t4','t8'])
  assert.equal(v5.sort((a,b)=>a.hungry2500-b.hungry2500)[0].id,'r1')
  assert.equal(+v5.find(r=>r.id==='m2').vacant2500,0)
})

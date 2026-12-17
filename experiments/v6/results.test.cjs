'use strict'
const {test}=require('node:test')
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs')
const plans=require('./plans.json')
const read=file=>fs.readFileSync(require('node:path').resolve(__dirname,'../../docs/',file),'utf8')
const {runs,ceiling}=JSON.parse(read('v6-data.js').slice('window.V6DATA='.length))
const [head,...lines]=read('v6-results.csv').trim().split(/\r?\n/)
const keys=head.split(',')
const rows=lines.map(line=>{
  const cols=line.split(',')
  assert.equal(keys.length,cols.length)
  return Object.fromEntries(cols.map((v,j)=>[keys[j],v]))
})
const get=id=>runs.find(r=>r.id===id)
const at=(id,t)=>get(id).frames.find(s=>s.tick===t)
test('same map, V5 M2 strategy, energy limits and T2000 end-to-end accounting',()=>{
  assert.deepEqual(plans.find(p=>p.id==='m2').plan,require('../v5/plans.json').find(p=>p.id==='m2').plan)
  assert.equal(get('m2').stats.tick,2991)
  assert.equal(ceiling,2*3000*(1+Math.floor(2000/300))+300+2000)
  assert.equal(45200-ceiling,900)
  for(const run of runs){
    let last
    for(const f of run.frames){
      assert.equal(f.harvested+300+f.passive,f.upgrades+f.spent+f.loss+f.bank+f.pile+f.carried+f.buried)
      assert(f.passive<=f.tick)
      if(f.tick<=2000)assert(f.upgrades+f.spent<=ceiling)
      assert(f.assistEnergy<=f.assistTaken&&f.assistBank<=f.assistEnergy)
      if(last)for(const k of ['tick','upgrades','harvested','assistTrips','assistEnergy','reroutes'])assert(f[k]>=last[k])
      last=f
    }
    assert.equal(last.tick,run.milestones.rcl3)
    assert.equal(last.rcl,3)
    assert.equal(last.upgrades,45200+last.progress)
    assert.equal(run.stats.errors,0)
    assert.equal(at(run.id,1999).tick+1,at(run.id,2000).tick)
    if(run.plan.assistJob)assert(last.assistEnergy>0,run.id)
    if(run.plan.routeGap)assert(last.reroutes>0,run.id)
  }
})
test('CSV checkpoints and SHA-256 match the published plans and engine modules',()=>{
  for(const list of [plans,runs,rows]){
    assert.equal(list.length,41)
    assert.equal(new Set(list.map(r=>r.id)).size,41)
  }
  for(const entry of plans){
    const r=get(entry.id),row=rows.find(v=>v.id===entry.id)
    assert.equal(row.sha256,crypto.createHash('sha256').update(JSON.stringify(modules(entry))).digest('hex'))
    assert.equal(+row.rcl3,r.milestones.rcl3)
    for(const t of [500,1999,2000])for(const k of ['upgrades','harvested','spent','loss','bank','passive','carried','pile','buried','assistEnergy','reroutes']){
      assert.equal(+row[k+t],at(entry.id,t)[k])
    }
  }
})
test('actual rankings and ablations use measured feature combinations',()=>{
  const v6=runs.filter(r=>!r.baseline)
  assert.equal(v6.filter(r=>r.stats.tick<3000).length,37)
  assert.equal(Math.min(...v6.map(r=>r.stats.tick)),2982)
  assert.equal(get('f1').stats.tick,2982)
  assert.equal(Math.max(...v6.map(r=>at(r.id,2000).upgrades)),26434)
  assert.equal(at('c6',2000).upgrades,26434)
  assert.equal(Math.max(...v6.map(r=>at(r.id,500).harvested)),5912)
  for(const [id,missing] of [['f1','d1'],['f2','a7'],['f3','i1']]){
    const trial=plans.find(p=>p.id===id)
    const add=plans.find(p=>p.id===missing)
    const base=plans[0].plan
    const delta=Object.fromEntries(Object.entries(add.plan).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(base[k])))
    assert.deepEqual({...trial.plan,...delta},plans.find(p=>p.id==='c1').plan)
  }
})

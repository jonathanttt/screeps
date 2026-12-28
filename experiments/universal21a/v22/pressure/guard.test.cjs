'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {jobs,build,inspect,summarize}=require('./trials.cjs')
test('challenge isolates a short-lived warning from pricing, combat and spawn orders',()=>{
  const {warning}=require('./guard.cjs')
  assert.equal(warning(9,0,0,false),0)
  assert.equal(warning(10,0,1,false),160)
  assert.equal(warning(11,0,0,true),161)
  assert.equal(warning(150,161,0,false),161)
  assert.equal(warning(161,161,0,false),0)
  const a=build('Alert'),b=build('Cover')
  assert.deepEqual(Object.keys(a).filter(k=>a[k]!==b[k]),['defense','he_defense'])
  for(const key of ['defense','he_defense'])new Function('module','require',a[key])
})
test('early refill and screening use the same Restore economy in both phases',()=>{
  const [a,b,c]=['Restore','Ready','Screen'].map(build)
  for(const key of Object.keys(a)){
    if(!/^(he_)?(defense|wartime)$/.test(key))assert.equal(a[key],b[key])
    if(!/^(he_)?wartime$|^h[ef]_main$/.test(key))assert.equal(c[key],b[key])
  }
  for(const p of ['','he_']){
    assert(b[p+'defense'].includes('status.towerTarget = guard.tower'))
    assert(c[p+'wartime'].includes("require('commands').screen"))
    assert(c[p?'he_main':'hf_main'].includes("require('commands').finish"))
  }
  for(const mod of [a,b,c])for(const code of Object.values(mod))new Function('module','require',code)
})
test('only an actual transfer, not a move order or unassigned load, counts as a transfer',()=>{
  const fleet=[{name:'C',type:'creep',room:'E53N17',store:{energy:100},user:'x'}]
  const m={v22:{mode:'expand'},creeps:{C:{role:'c'}}}
  const take=(resupply,w={})=>inspect({wartime:w,defense:{deficit:80,resupply}},fleet,'E53N17','x',m)
  assert.equal(take(null).reason,'unassigned')
  assert.equal(take({move:0}).reason,'move')
  assert.equal(take({transfer:-6}).reason,'attempt')
  assert.equal(take(null,{pause:true}).reason,'paused')
  assert.equal(take(null,{pause:true,transfer:0}).reason,'emergency-transfer')
})
test('the same clocks and controls are mandatory, rebuilding a destroyed tower does not hide the loss',()=>{
  assert.equal(jobs.length,25)
  const rows=jobs.map(({trial,arm})=>({trial,arm,code:arm,towers:2,loss:arm==='Ready'&&trial==='standard'?639:null,
    upgrades:100,damage:0,delivered:70,deaths:0,stock:50,cpu:8}))
  const result=summarize(rows)
  assert.equal(result.gates.find(g=>g.arm==='Ready').holdsAll,false)
  assert.equal(result.gates.find(g=>g.arm==='Screen').holdsAll,true)
  assert.throws(()=>summarize(rows.slice(1)))
})

'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {policy,plan,build,summarize}=require('./reinvest.cjs')
const jobs=require('./reinvest-lock.json')
test('count only profitable reserved trips within the known lease',()=>{
  const p=policy(),line={work:5,cycle:100,capacity:500}
  assert(!p.marginal(line,4,274,50)) // two trips cover cost, no profit
  assert(p.marginal(line,4,374,50))
  assert(!p.marginal({...line,work:2},4,999,50))
  assert(!p.marginal({...line,capacity:1000},4,999,50))
  global.Game={time:300}
  global.Memory={}
  assert(!p.extra(()=>false,{reserved:400,seen:200},50)(line,4))
  assert(p.extra(()=>true,{reserved:0,seen:300},50)(line,4))
  assert(!p.extra(()=>false,{foreign:true,reserved:900,seen:300},50)(line,4))
  assert(p.extra(()=>false,{reserved:400,seen:300},50)(line,4))
  assert.equal(Memory.reinvest.passes,1)
})
test('defer discretionary upgrade bids only for an actual funding gap in the same tick',()=>{
  const p=policy(),e={rate:12,stock:50}
  global.Game={time:600}
  global.Memory={}
  const bid={role:'rc',gain:450,charge:650}
  const room={energyAvailable:600,energyCapacityAvailable:700}
  for(const patch of [{gain:-1},{role:'scout'},{charge:500},{charge:800}])p.note({...bid,...patch},room,{})
  assert.equal(Memory.reinvest,undefined)
  p.note(bid,room,{})
  const s=Memory.reinvest
  assert(p.defer(s,{},e,18,3,600))
  assert(!p.defer(s,{},e,18,3,601))
  assert(!p.defer(s,{},e,14,3,600))
  assert(!p.defer(s,{due:'rm'},e,18,3,600))
  assert(!p.defer(s,{}, {...e,stock:200},18,3,600))
  assert(!p.defer(s,{}, {...e,rate:18},18,3,600))
})
test('Rally remains identical and phase F and military are frozen for every candidate',()=>{
  assert.deepEqual(plan(),jobs)
  const {r}=build(jobs[0].seed,0)
  const {engineArgs}=require('./expansion.cjs')
  assert.deepEqual(engineArgs(jobs[0],39720,r.league.variant),[0,20000,39720,jobs[0].seed,'Invest'])
  assert.throws(()=>engineArgs(jobs[0],39720,'Hybrid'))
  const [base,capacity,yielding,both]=r.league.roles.map(i=>r.modules[i])
  const normal=s=>s.replace(/[WE]\d+[NS]\d+/g,'*')
  for(const m of [capacity,yielding,both]){
    for(const k of ['u18remote','u16scale','block','wedge','main'])assert.equal(normal(m[k]),normal(base[k]))
    for(const src of Object.values(m))new Function('module','require',src)
  }
  assert(!capacity.he_u18remote.includes('.note(next'))
  assert(!yielding.he_u18remote.includes('.extra(require'))
  const rows=jobs.flatMap(j=>j.versions.map((version,k)=>({version,seat:j.roles[k],seed:j.seed,growth:100+k,
    tail:15+k,delivered:45,dead:5,passes:1,waits:1})))
  const a=summarize(rows)
  assert.equal(a.maps[0].effects.growth.interaction,0)
  assert.equal(a.repeat.length,3)
  rows[1].tail=12
  assert(!summarize(rows).repeat.includes('Capacity'))
})

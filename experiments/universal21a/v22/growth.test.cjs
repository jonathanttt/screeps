'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {policy}=require('./growth.cjs')
const {capacity,truck,worker,guard}=policy()
const {plan,build,costs}=require('../league/diagnostic/growth.cjs')
const jobs=require('../league/diagnostic/growth-lock.json')
test('payroll, technology and demand before discretionary construction',()=>{
  const state={level:4,have:8,limit:20,mode:'expand',net:15,load:60,
    active:2,backlog:480,risk:false,floor:false,energy:700,replace:400}
  const q=changes=>capacity({...state,...changes})
  assert.equal(q().goal,10)
  assert.equal(q({have:10,level:3,limit:10}).goal,10)
  assert.equal(q({backlog:0,risk:true}).reason,'escort')
  for(const patch of [{net:9},{mode:'sprint'},{floor:true},{replace:800},{backlog:0},{mode:'emergency'}])
    assert.equal(q(patch).goal,8)
})
test('larger orders only spend energy already present',()=>{
  assert.equal(truck(7,900,600,50,true),9)
  assert.equal(truck(7,1200,600,50,false),7)
  assert.equal(truck(7,1300,500,200,true),7)
  assert.equal(worker(5,900,8,300,15),7)
  assert.equal(worker(5,900,8,100,15),5)
  assert.equal(guard(650,true),null)
  assert.equal(guard(1000,false),null)
  for(let n=700;n<=1800;n+=50){
    const {r,h}=guard(n,true)
    assert(200*r+300*h<=n)
  }
})
test('bound P to V22 director in both phases, retain frozen controls and schedule',()=>{
  assert.deepEqual(plan(),jobs)
  const {r,job}=build(jobs[0].seed,0)
  const {engineArgs}=require('../league/diagnostic/expansion.cjs')
  assert.equal(engineArgs(job,39721,r.league.variant)[4],'Growth')
  const [scale,buildOnly,base]=r.league.roles.map(i=>r.modules[i])
  for(const m of [scale,buildOnly,base]){
    for(const s of Object.values(m))new Function('module','require',s)
    assert.equal(m.v22Director,base.v22Director)
  }
  for(const p of ['','he_']){
    assert.match(scale[p+'u18remote'],/growth'\).truck/)
    assert.doesNotMatch(buildOnly[p+'u18remote'],/growth'\).truck/)
    assert.equal(scale[p+'infra'],buildOnly[p+'infra'])
    assert.match(scale[p+'u16scale'],/growth'\).worker/)
  }
  assert.equal(base.growth,undefined)
  assert.equal(costs({frames:[{ledger:[{extensionValue:9000}],cost:[{build:9500}]}]},0,{growth:20000}).adjusted,15500)
})

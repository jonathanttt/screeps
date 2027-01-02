'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {plan}=require('./planner.js')

// API example. All quotes and costs below are synthetic, never live orders.
// Ten HEAL parts require 300 LO. Benefit is expected avoided losses plus
// protected haulage if ready by deadline, net of extra escort operating costs.
// Rates include downtime. Cost is the entire ore batch including hauling and
// opportunity cost. An available lab counts only if it can join the reaction.
// energyBudget covers the entire ramp, including projected south-room funds.
function example(){
  return {
    home:{rcl:6,labs:0,terminal:false,extractor:false,buildRate:10,energyBudget:200000},
    parts:10,horizon:20000,benefit:5000,
    market:{credits:10000,energyPerCredit:1,LO:{amount:300,price:3,fee:10},L:{amount:300,price:1,fee:10}},
    oxygen:{amount:49360,rate:1,cost:400},
    south:{owned:false,claimable:true,rcl:0,upgradeRate:15,buildRate:10,extraCost:15000,
      netPerTick:5,amount:50000,rate:1,cost:1000}
  }
}
const row=(x,id)=>plan(x).rows.find(r=>r.id===id)

test('a new lab network does not amortize on a single modest deployment',()=>{
  const x=example(),data=plan(x)
  assert.equal(data.choice,'wait')
  assert.equal(data.amount,300)
  assert.equal(data.city.upgrade,1800200)
  assert.equal(data.city.ready,120014)
  assert.equal(row(x,'buyLO').build,150000)
  assert.equal(row(x,'buyL').build,255000)
  assert.equal(row(x,'mineL').energy,1976800)
  assert.deepEqual(row(x,'mineL').reasons,['deadline','budget'])
})
test('a single lab, terminal and affordable sell order suffice for immediate boosts',()=>{
  const x=example()
  Object.assign(x.home,{terminal:true,labs:1})
  x.deadline=2
  assert.equal(plan(x).choice,'buyLO')
  assert.equal(row(x,'buyLO').energy,210)
  assert.equal(row(x,'buyLO').cost,1110)
  x.benefit=1110
  assert.equal(plan(x).choice,'wait')
  x.market.credits=1
  assert.deepEqual(row(x,'buyLO').reasons,['credits'])
})
test('three existing labs favor importing L only if reactions finish in time',()=>{
  const x=example()
  Object.assign(x.home,{labs:3,terminal:true,extractor:true})
  assert.equal(plan(x).choice,'buyL')
  assert.equal(row(x,'buyL').cost,910)
  assert.equal(row(x,'buyL').ready,892)
  x.deadline=891
  assert.equal(plan(x).choice,'buyLO')
  x.market.LO.amount=299
  assert.equal(plan(x).choice,'wait')
  x.deadline=20000
  x.oxygen.amount=299
  assert.equal(plan(x).choice,'wait')
})
test('reservation alone cannot operate our extractor, owned RCL6 can supply L without a terminal',()=>{
  const x=example()
  Object.assign(x.home,{labs:3,extractor:true})
  delete x.market
  x.south.claimable=false
  assert.deepEqual(row(x,'mineL').reasons,['ownership'])
  Object.assign(x.south,{owned:true,rcl:6,extractor:true,extraCost:0})
  assert.equal(plan(x).choice,'mineL')
  assert.equal(row(x,'mineL').cost,1600)
})
test('only incremental colony gains are credited, never a windfall for an unprofitable boost',()=>{
  const x=example()
  Object.assign(x.home,{labs:3,extractor:true,energyBudget:500000})
  Object.assign(x.south,{owned:true,rcl:5,progress:1200000,netPerTick:10})
  const r=plan(x)
  assert.equal(r.city.upgrade,15000)
  assert.equal(r.city.otherIncome,190000)
  assert.equal(r.city.shortfall,0)
  assert.equal(row(x,'mineL').cost,6600)
  assert.equal(r.choice,'wait')
  x.benefit=8000
  assert.equal(plan(x).choice,'mineL')
  x.south.netPerTick=-2
  assert.equal(plan(x).choice,'wait')
})
test('unknown prices or unbuildable rooms defer purchases, invalid part count is rejected',()=>{
  const x=example()
  x.benefit=500000
  x.home.rcl=5
  assert.equal(plan(x).choice,'wait')
  x.home.rcl=6
  delete x.market.energyPerCredit
  assert.equal(plan(x).choice,'wait')
  x.parts=1.5
  assert.throws(()=>plan(x), TypeError)
})

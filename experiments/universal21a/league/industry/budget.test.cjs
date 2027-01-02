'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {rank}=require('./upgrade-budget.js')
const sim=require('./upgrade-results.json')
test('two 5 WORK bodies lose one GH point per tick, not one per life',()=>{
  const d=require('./five-results.json')
  for(const x of rank({workers:2,productive:100}).rows){
    const lane=d.lanes.find(y=>y.compound===x.id)
    assert.equal(x.extra,lane.extraProgress*2)
    assert.equal(x.cap,x.extra-2*lane.boostEnergy)
  }
  assert.equal(rank({workers:2,productive:100}).rows[0].extra,400)
})
const market={energyPerCredit:2,credits:1000,GH:{price:1,amount:300,fee:10},XGH2O:{price:2,amount:300,fee:20}}
test('engine gains, startup and absent quotes',()=>{
  const a=rank({productive:100})
  for(const x of a.rows){
    const observed=sim.lanes.find(r=>r.compound===x.id)
    assert.equal(x.extra,observed.extraProgress)
    assert.equal(x.cap,x.extra-observed.boostEnergy)
    assert.equal(x.net,null)
  }
  assert.equal(a.choice,'wait')
})
test('do not spend the same credits twice or ignore freight and setup',()=>{
  const a=rank({productive:1000,market,build:150000,cohorts:50,freight:10})
  assert.equal(a.choice,'XGH2O')
  assert.equal(a.rows[2].net,10000-3000-200-10-1220)
  assert.equal(rank({productive:1000,market,build:150000}).choice,'wait')
  assert.equal(rank({productive:1000,market:{...market,credits:300}}).choice,'GH')
  assert.equal(rank({productive:1000,market:{...market,credits:299}}).choice,'wait')
  assert.throws(()=>rank({productive:1501}))
})
test('local survey counts actual creep boosts independently from lab stock',()=>{
  const {describe}=require('./survey.cjs')
  const row=describe('E1N1',[{type:'controller',level:6,user:'1'},{type:'lab',user:'1',store:{GH:30,energy:20}},
    {type:'creep',user:'2',body:[{boost:'LO'}]},{type:'creep',user:'1',body:[{boost:'GH2O'}]}])
  assert.deepEqual(row.labs,['GH'])
  assert.deepEqual(row.boosts,['GH2O'])
})

'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const C=require('@screeps/common/lib/constants')
const {create}=require('../../e/cost.cjs')
const {income}=require('../engine/score.cjs')
const {side}=require('../diagnostic/greed-report.cjs')
const lab=energy=>({_id:'lab',type:'lab',store:{energy},room:'home',user:0})
function budget(){
  return create(['home'],[{room:0}],o=>o.user,C,[lab(200)])
}
test('same-tick fill and withdrawal do not hide a lab boost or double charge it',()=>{
  const b=budget()
  const move=(objectId,targetId,amount,resourceType='energy')=>({event:C.EVENT_TRANSFER,objectId,data:{targetId,amount,resourceType}})
  b.step(1,[lab(200)],[JSON.stringify([move('c','lab',50),move('lab','d',10),move('lab','d',60,'GH')])],[])
  assert.equal(b.snapshot()[0].boostEnergy,40)
  b.step(2,[lab(100)],[[move('lab','d',100)]],[])
  assert.equal(b.snapshot()[0].boostEnergy,40)
  assert(!b.snapshot()[0].labIncomplete)
  b.step(3,[],[],[])
  assert.equal(b.snapshot()[0].boostEnergy,40)
  assert.equal(b.snapshot()[0].labIncomplete,true)
})
test('unexplained lab losses without whole-part energy charges are flagged',()=>{
  const b=budget()
  b.step(1,[lab(199)],[],[])
  assert.equal(b.snapshot()[0].labIncomplete,true)
  assert.equal(b.snapshot()[0].boostEnergy,undefined)
})
test('boosts affect net and progress separately, legacy scores need no boost fields',()=>{
  const f={tick:50,creeps:[],scores:[{rooms:{},harvest:1500,remoteHarvest:0,upgrades:1800}],
    ledger:[{liquid:0,creepValue:0,spawningValue:0,builtValue:0,attackDeaths:0}],
    account:{combat:[],sides:[{raidCost:0,escortCost:0}]},
    flow:[{delivered:0,harvested:0,decay:0,taken:0,poached:0,ground:0,transit:0}],
    cost:[{spawn:0,build:0,repair:0,tower:0,remoteCars:0,upgrade:1000,boostEnergy:200}]}
  const d={players:[{room:0}],frames:[{...f,tick:1},f]}
  assert.equal(income(f,0),1300)
  const s=side(d,0,50)
  assert.equal(s.offloadGap,300)
  assert.equal(s.score,1800)
  delete f.cost[0].boostEnergy
  delete f.cost[0].upgrade
  f.scores[0].upgrades=1000
  assert.equal(income(f,0),1500)
  assert.equal(side(d,0,50).offloadGap,500)
})

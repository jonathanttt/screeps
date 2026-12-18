'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {decide}=require('./policy.js')

// Artificial estimates in energy and ticks. No live or benchmark inputs.
const proposal=Object.freeze({
  id:'north',remainingTicks:1000,remainingCost:7000,successChance:.8,netPerTick:5
})
const base=Object.freeze({
  safe:true,stock:26000,replacements:5000,defenseFloor:3000,
  homeNet:-1,horizon:5000,project:proposal
})
const edit=changes=>({...base,project:{...proposal,...changes}})

test('a temporary deficit is affordable and leaves positive expected value',()=>{
  const result=decide(base)
  assert.deepEqual(result,{mode:'expansion',action:'invest',reason:'profitable',
    homeGap:0,worstGap:0,expectedNet:9000,paybackTicks:2750,projectId:'north',errors:[]})
  assert.deepEqual(decide(base),result)
})
test('profit cannot make the worst-case cash gap disappear',()=>{
  const result=decide({...base,stock:19000})
  assert.equal(result.homeGap,0)
  assert.equal(result.worstGap,1000)
  assert.equal(result.expectedNet,9000)
  assert.equal(result.mode,'economy')
  assert.equal(result.action,'freeze')
  assert.equal(result.reason,'unfunded')
  assert.equal(decide({...base,stock:20000}).action,'invest')
})
test('future home receipts cannot fund the initial payment',()=>{
  const result=decide({...base,homeNet:10,stock:14000})
  assert.equal(result.worstGap,1000)
  assert.equal(result.action,'freeze')
})
test('unsafe or insufficient home funds immediately freeze an existing investment',()=>{
  const initial=decide(base)
  for(const [input,reason] of [[{...base,safe:false},'unsafe'],[{...base,stock:12000},'protect_home']]){
    const halt=decide(input,initial)
    assert.equal(halt.mode,'defense')
    assert.equal(halt.action,'freeze')
    assert.equal(halt.reason,reason)
  }
  const empty=decide({...base,stock:12000})
  assert.equal(empty.homeGap,1000)
  assert.equal(empty.worstGap,8000)
})
test('a new threat resets the two-observation all-clear check',()=>{
  const threat={...base,safe:false}
  const frozen=decide(threat)
  const pending=decide(base,frozen)
  assert.equal(pending.reason,'confirm_clear')
  assert.equal(pending.action,'freeze')
  assert.equal(decide(base,pending).action,'invest')
  assert.equal(decide(base,decide(threat,pending)).reason,'confirm_clear')
})
test('short horizon, lost probability and recurring opportunity cost reverse the decision',()=>{
  const delayed=decide(edit({remainingTicks:5000}))
  assert.equal(delayed.reason,'no_output_window')
  assert.equal(delayed.expectedNet,-7000)
  const unlikely=decide(edit({successChance:.2}))
  assert.equal(unlikely.reason,'no_profit')
  assert.equal(unlikely.paybackTicks,8000)
  const unprofitable=decide(edit({netPerTick:-2}))
  assert.equal(unprofitable.reason,'unfunded')
  assert.equal(unprofitable.worstGap,2000)
  assert.equal(unprofitable.paybackTicks,null)
  assert.equal(decide(edit({netPerTick:0})).reason,'no_return')
  assert.equal(decide(edit({successChance:0})).reason,'no_return')
})
test('only the same ongoing project may proceed with a thin positive margin',()=>{
  const approved=decide(base)
  const narrow=edit({successChance:1,netPerTick:1.8})
  assert.equal(decide(narrow).reason,'entry_margin')
  assert.equal(decide(narrow,approved).action,'continue')
  assert.equal(decide({...narrow,project:{...narrow.project,id:'west'}},approved).reason,'entry_margin')
  const loss=decide(edit({successChance:1,netPerTick:1.75}),approved)
  assert.equal(loss.expectedNet,0)
  assert.equal(loss.reason,'no_profit')
  assert.equal(decide(narrow,loss).action,'freeze')
})
test('past spending cannot rescue a losing investment or bury a good one',()=>{
  const prior=decide(base)
  const left={remainingCost:2000,remainingTicks:500}
  for(const netPerTick of [.2,4]){
    const a=decide(edit({...left,netPerTick}),prior)
    const b=decide(edit({...left,netPerTick,alreadySpent:1000000}),prior)
    assert.deepEqual(a,b)
    assert.equal(a.action,netPerTick===4?'continue':'freeze')
  }
})
test('an absent proposal preserves the home floor, and zero outstanding cost needs no payback',()=>{
  const idle=decide({...base,project:null})
  assert.equal(idle.action,'idle')
  assert.equal(idle.mode,'economy')
  assert.equal(idle.worstGap,0)
  assert.equal(idle.paybackTicks,null)
  const immediate=decide(edit({remainingCost:0,remainingTicks:0}))
  assert.equal(immediate.paybackTicks,0)
  assert.equal(immediate.expectedNet,20000)
})
test('invalid or missing data fail closed without mutating input',()=>{
  for(const bad of [null,{},{...base,horizon:0},{...base,safe:1},{...base,stock:-1},
    {...base,replacements:1.5},{...base,homeNet:Infinity},{...base,homeNet:Number.MAX_SAFE_INTEGER}]){
    const r=decide(bad)
    assert.equal(r.mode,'defense')
    assert.equal(r.action,'freeze')
    assert(r.errors.length>0)
  }
  for(const invalid of [edit({successChance:1.1}),edit({netPerTick:NaN}),edit({id:'  '}),
    edit({remainingTicks:-1}),edit({remainingCost:'2000'}),edit({netPerTick:Number.MAX_SAFE_INTEGER}),
    {...base,project:undefined}]){
    const r=decide(invalid)
    assert.equal(r.mode,'economy')
    assert.equal(r.reason,'invalid_project')
    assert.equal(r.action,'freeze')
    assert(r.errors.length>0)
  }
})

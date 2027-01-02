'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {estimate,request}=require('./step.js')
const {code}=require('./run.cjs')
Object.assign(global,{WORK:'work',MOVE:'move',CARRY:'carry'})
test('350 raises the drill size only when a replacement is due',()=>{
  const next=()=>({job:'drill',body:[WORK,WORK,MOVE]})
  assert.equal(request(next,[],[],300).body.length,3)
  assert.equal(request(next,[],[],350).body.length,4)
  assert.equal(request(()=>null,[],[],350).slot,6)
  assert.equal(request(()=>null,[{spawning:true,memory:{job:'truck',slot:6}}],[],350).slot,7)
})
test('break-even includes two truck bills and extra WORK',()=>{
  assert.equal(estimate(950,1).net,0)
  assert.equal(estimate(1300,.8).net,360)
  assert(estimate(1300,.70).net<0)
})
test('the additional local growth rules are opt-in only',()=>{
  const current=code('town').modules,next=code('step').modules
  assert(!current.step)
  assert(next.step)
  assert.equal(next.bootstrap,current.bootstrap)
  assert(next.local.includes('step.invest('))
  assert(next.invest.includes("plan.mode==='step'"))
})

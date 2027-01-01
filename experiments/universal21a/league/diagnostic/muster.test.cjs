'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const screen=require('./muster-policy.js')
const {classify}=require('./muster-plan.cjs')
const {at}=require('./post-audit.cjs')
function body(role,n){
  return {memory:{role,target:'ore',slot:0},getActiveBodyparts:part=>part==='work'?n:0}
}
test('a miner without WORK frees the berth, retains cargo and can return if healed',()=>{
  const c=body('rm',0),u=body('rm',1),h=body('rc',0),e=body('rm',0)
  e.spawning=true
  c.store={energy:40}
  const status={idle:0,relieved:0,restored:0}
  const recall=[]
  const one=units=>screen(units,'work',status,c=>recall.push(c))
  const units=[c,u,h,e]
  one(units)
  assert.equal(units.length,4)
  assert.equal(c.memory.slot,0)
  status.enabled=true
  one(units)
  assert.deepEqual(units,[u,h,e])
  assert.equal(recall[0],c)
  assert.equal(c.store.energy,40)
  assert.equal(c.memory.role,'injured')
  assert.equal(c.memory.slot,undefined)
  one([c])
  assert.equal(status.relieved,1)
  c.getActiveBodyparts=()=>1
  one([c])
  assert.equal(c.memory.role,'rm')
  assert.equal(status.restored,1)
})
test('selection reads the stored body and tolerates an absent fleet entry',()=>{
  const m={creeps:{miner:{role:'rm',remote:true,v13e:true,target:'x',line:'ore'}},v13eStatus:{remote:{fleetD:[]}}}
  const c={type:'creep',name:'miner',user:'A',body:[{type:'work',hits:0},{type:'move',hits:80}]}
  assert.equal(classify(m,[c],'A')[0].counted,false)
  assert.equal(classify(m,[c],'B').length,0)
  m.v13eStatus.remote.fleetD.push({id:'ore',miners:1,work:0,capacity:500})
  assert.equal(classify(m,[c],'A')[0].carrier,500)
  c.body[0].hits=1
  assert.equal(classify(m,[c],'A').length,0)
})
test('a distant armed unit and a near attacker are distinct observation classes',()=>{
  const creeps=[[0,1,5,6,'rm',0],[1,1,13,16,'intercept',0],[0,1,7,5,'rc',0]]
  const a=()=>at({creeps},0,1,[[5,5]])
  assert(a().distant&&a().nearby&&a().empty)
  creeps[1][2]=6;creeps[1][3]=7
  assert(a().close&&!a().distant)
})

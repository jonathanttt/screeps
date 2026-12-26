'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {targets}=require('./patch.cjs')
const {clear}=require('./contain.cjs')
test('only surplus RCL6 rooms with storage get a higher reserve',()=>{
  assert.deepEqual(targets(5,700,5000,0,0,2),{tower:250,reserve:2800})
  assert.equal(targets(6,700,null,0,4000,0).tower,250)
  assert.equal(targets(6,700,700,0,4000,0).tower,250)
  assert.equal(targets(6,700,2883,2000,4000,0).tower,500)
  assert.deepEqual(targets(6,700,2883,527,30527,0),{tower:800,reserve:7000})
})
test('containment requires a clear margin for every creep and two accepted shots',()=>{
  const positions=[{x:10,y:10},{x:20,y:20}]
  const h=x=>({pos:{x,y:10}})
  assert.equal(clear([h(2)],positions,2),true)
  assert.equal(clear([h(2),h(3)],positions,2),false)
  assert.equal(clear([h(2)],positions,1),false)
  assert.equal(clear([],positions,2),false)
})
test('each treatment compiles and baseline remains identical',()=>{
  const {modules}=require('./lab/base.cjs').compile()
  const before=JSON.stringify(modules)
  for(const p of ['./patch.cjs','./contain.cjs']){
    const m=require(p).apply(modules)
    Object.values(m).forEach(s=>new Function(s))
    assert.equal(JSON.stringify(modules),before)
  }
})

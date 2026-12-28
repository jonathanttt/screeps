'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {observe,blocked}=require('./gate.cjs')
const {build,gateJobs}=require('./trials.cjs')
test('gate intelligence excludes friends, harmless scouts and unfinished units',()=>{
  const creep=(username,weapon,spawning=false)=>({pos:{x:27,y:45},owner:{username},spawning,getActiveBodyparts:p=>Number(p===weapon)})
  const enemies=[creep('f','R'),creep('s','M'),creep('a','R',true),creep('b','A'),creep('c','R')]
  assert.deepEqual(observe(enemies,['f'],'A','R'),[[27,45,2],[27,45,5]])
})
test('a border ambush blocks the relevant landing only, until visibility or expiry',()=>{
  const info={seen:100,path:['A','B'],fire:[[27,45,5]]}
  const check=(x,y,t,role='rc')=>blocked(t,info,[x,49],{x,y},role)
  assert(check(28,1,144))
  assert(!check(28,1,145))
  assert(!check(28,1,101,'scout'))
  assert(!check(10,1,101))
  assert(blocked(101,info,[10,49],{x:26,y:0},'rm'))
  assert(!blocked(101,{...info,path:['A','Z','B']},[28,49],{x:28,y:0},'rc'))
  info.fire=[]
  assert(!check(28,0,101))
})
test('Gate changes only remote dispatch and the order label in both phases',()=>{
  const a=build('Alert'),g=build('Gate')
  assert.deepEqual(Object.keys(g).filter(k=>a[k]!==g[k]),['u18remote','he_u18remote','commands'])
  for(const s of Object.values(g))new Function('require','module',s)
  assert.equal(new Set(gateJobs.map(j=>j.arm+j.trial)).size,14)
})

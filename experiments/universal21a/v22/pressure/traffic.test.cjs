'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {reentry}=require('./traffic.cjs')
const {build,trafficArms}=require('./trials.cjs')
test('apply the same defense package to the normalized Rally and Original controls',()=>{
  const t=require('./trials.cjs')
  assert.deepEqual(t.combine(build('Original')),build('Yield4'))
  const base=build('Rally'),m=build('Rally4')
  for(const k of ['main','wedge','block','dx','pPackage'])assert.equal(m[k],base[k])
  for(const code of Object.values(m))new Function('module','require',code)
  for(const p of ['','he_'])assert(m[p+'u18remote'].includes('yieldExit'))
})
function car(){
  const m={target:'N'}
  return (now,room,load=0,edge=true,target='N')=>{
    m.target=target
    return reentry(m,now,'H',room,edge,load,4)
  }
}
test('rapid empty return yields only the offending route, including the return tick',()=>{
  const c=car()
  assert(!c(1,'H'))
  assert(!c(2,'N'))
  assert(c(3,'H'))
  assert(!c(4,'H',0,false,'W'))
  assert(c(6,'H',0,false))
  assert(!c(7,'H',0,false))
})
test('loaded, normal and incompletely observed return trips never start a hold',()=>{
  for(const [tick,load,edge] of [[3,300,true],[3,0,false],[8,0,true]]){
    const c=car()
    c(1,'H');c(2,'N')
    for(let i=3;i<tick;i++)c(i,'N')
    assert(!c(tick,'H',load,edge))
  }
  const c=car()
  c(1,'H');c(2,'N')
  assert(!c(4,'H'))
})
test('both hold durations leave the spawn, economy and combat modules unchanged',()=>{
  const base=build('Range')
  for(const arm of trafficArms){
    const m=build(arm)
    const changed=Object.keys(base).filter(k=>m[k]!==base[k])
    assert.deepEqual(changed,['u18remote','he_u18remote','commands'])
    for(const k of changed)new Function('module','require',m[k])
  }
})

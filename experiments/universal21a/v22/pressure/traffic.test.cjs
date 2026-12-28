'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {reentry}=require('./traffic.cjs')
const {build,trafficArms}=require('./trials.cjs')
test('recovery can pay for an emergency miner after closing the prior budget',()=>{
  for(const arm of ['Rally','Rally4']){
    const {hf_main,fBudget}=build(arm)
    assert.equal(hf_main.split("require('fBudget').begin(").length,2)
    assert(hf_main.indexOf("require('fBudget').begin(")<hf_main.indexOf("require('wartime').run("))
    const module={},memory={v13eStatus:{}}
    new Function('module','Memory','BODYPART_COST',fBudget)(module,memory,{work:100})
    const b=module.exports,sp={room:{energyAvailable:300}}
    b.begin(sp,[]);b.finish()
    memory.v13eStatus={}
    b.begin(sp,[])
    assert(b.local(['work'],'m'))
    b.paid(['work'],'m')
    assert.equal(memory.v13eStatus.budget.cost,100)
    b.finish()
  }
})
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

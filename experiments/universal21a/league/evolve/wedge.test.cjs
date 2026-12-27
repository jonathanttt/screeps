'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {wedge}=require('./wedge.cjs')
const {plan,build}=require('./trial.cjs')
test('Concentrate on one feasible line after a dry interval, release on recovery',()=>{
  const s={},book={a:{seen:850,risk:805,enemy:5},b:{seen:850,risk:812,enemy:1}}
  const lines={a:{source:{cost:30}},b:{source:{cost:50}}}
  const p=(now,back)=>wedge().plan(s,['a','b'],book,lines,back,now)
  assert.equal(p(750,50),null)
  assert.equal(p(850,150),'b')
  lines.b.brake=1000
  assert.equal(p(855,150),'a')
  assert.equal(p(950,2150),null)
  assert.equal(p(1050,4150),null)
})
test('No blind reinforcements or attacks on an invalid destination',()=>{
  for(const bad of [{foreign:true},{blocked:true},{until:1200},{issue:'no path'}]){
    const v=wedge().plan({snap:{at:700,back:0}},['r'],{r:{risk:782,seen:790}},{r:{...bad,source:{}}},0,800)
    assert.equal(v,null)
  }
})
test('Keep last escort with threatened workers. At most three units redirect',()=>{
  global.Game={time:700};global.RANGED_ATTACK='r';global.ATTACK='a'
  const force=Array.from({length:5},(_,i)=>({room:{name:i===0?'urgent':'free'},
    memory:{target:'old'},getActiveBodyparts:()=>2,ticksToLive:800-i}))
  wedge().rally(force,'target',{urgent:{clients:[{pos:{getRangeTo:()=>3}}],enemies:[force[1]]}})
  assert.equal(force[0].memory.target,'old')
  assert.equal(force.filter(c=>c.memory.target==='target').length,3)
})
test('Boost only solvent restarts and first trucks',()=>{
  const rank=(role,gain,capacity)=>wedge().boost({room:'a',rank:1,role,gain,d:{capacity}},'a').rank
  assert.equal(rank('rm',1,50),1101)
  assert.equal(rank('rc',1,0),1101)
  assert.equal(rank('rc',1,50),1)
  assert.equal(rank('rm',0,50),1)
})
test('Locked Climb, E and terrain, both policies compile in the game sandbox',()=>{
  assert.deepEqual(plan(),require('./trial.json'))
  for(const m of build(0).modules)for(const key of ['block','u18remote','he_u18remote','wedge']){
    if(m[key])new Function('module','require',m[key])
  }
})

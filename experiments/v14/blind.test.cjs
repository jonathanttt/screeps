'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {spec,report,blind}=require('./blind-verify.cjs')
const {check,sourceHash,excluded}=require('./draw.cjs')
const {prepare}=require('./plan.cjs')
test('Both players share one controller, four V14 features, and unchanged V13 starting conditions',()=>{
  for(const seed of [...spec.seeds, ...(blind?.seeds||[151796])]){
    const a=prepare(seed)
    const b=require('../v13/plan.cjs').prepare(seed,'open','v13range')
    assert.deepEqual(a.players,b.players)
    assert.deepEqual(a.world.terrain,b.world.terrain)
    for(const [id,m] of a.modules.entries()){
      for(const k of ['fleet','starvation','relay','roi'])assert(m[k])
      for(const [k,code] of Object.entries(m)){
        if(k!=='plan')assert.equal(code,a.modules[1-id][k])
        new Function(code)
      }
    }
  }
})
test('29,999 passes, 30,000 and missing do not; both players share a map',()=>{
  const race=(a,b)=>({v14:{controllerSteps:26,summary:[{rcl5:a},{rcl5:b}]}})
  const {wins}=report({1:race(29999,30000),2:race(null,39),3:race(3001,4001)},[1,2,3])
  assert.deepEqual(wins,{fast:4,both:1,sides:6,finished:5,short:[0,0],long:[4,6]})
})
test('Reject reused seeds and altered strategy sources',()=>{
  const candidate={...spec,seeds:Array.from({length:10},(_,i)=>110001+i),sourceHash:sourceHash()}
  check(candidate)
  assert.throws(()=>check({...candidate,sourceHash:'broken'}))
  assert.throws(()=>check({...candidate,seeds:[...candidate.seeds.slice(1),spec.seeds[0]]}))
  assert.throws(()=>check({...candidate,seeds:candidate.seeds.map(()=>123457)}))
  if(blind)check(blind)
})

test('Select a single global winner, using capped time only to break ties',()=>{
  const {rank}=require('./selection.cjs')
  assert(rank({fast:4,total:250000},{fast:3,total:220000})<0)
  assert(rank({fast:4,total:250000},{fast:4,total:220000})>0)
})
test('Extra capacity requires persistent losses on a home line and releases after clearing',()=>{
  const b=require('./relay_fleet/backlog.js')
  const f={i:0,j:0},flow={f,team:[{}],src:{}},row={trips:7,cycle:193}
  const step=n=>b.observe([row],[flow],[{pos:{inRangeTo:()=>true},amount:n}])
  for(let i=0;i<119;i++)step(5000)
  assert.equal(b.goal(row,f,7,13,10),13)
  step(5000)
  assert.equal(b.goal(row,f,7,13,10),19)
  assert.equal(b.goal(row,{...f,j:1},7,13,10),13)
  for(let i=0;i<360;i++)step(5000)
  assert.equal(b.goal(row,f,7,13,10),31)
  for(let i=0;i<120*18;i++)step(0)
  assert.equal(b.goal(row,f,7,13,10),13)
})

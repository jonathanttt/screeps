'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {sample,observe,target,limit,WINDOW}=require('./policy.js')
const {combine,seeds}=require('./audit.cjs')
const recorded=require('./sample.json')
const {apply}=require('./index.js')
const vm=require('node:vm')

function observeWindows(dry,rate=12,work=20){
  const state={}
  observe(state,0,5,work,0,0,0)
  for(const [i,d] of dry.entries())for(let j=1;j<=WINDOW;j++){
    const tick=i*WINDOW+j
    observe(state,tick,5,work,d,0,tick*rate)
  }
  return state
}
test('a single shock, 20% exactly, or a recovered window never cuts the queue',()=>{
  for(const samples of [[6],[4,4],[7,0],[8,8,1]]){
    const s=observeWindows(samples)
    assert.equal(target(18,s,20,12),18)
  }
})
test('two consecutive shortages only trim future orders, preserving headroom and a floor',()=>{
  const state=observeWindows([8,7])
  assert.equal(target(18,state,0,12),13)
  assert.equal(target(18,state,0,15.1),17)
  assert.equal(target(18,state,0,18),18)
  assert.equal(target(23,state,0,12),18)
  assert.equal(target(13,observeWindows([20,20],0),0,0),10)
  assert.equal(target(18,state,18*12,10),18)
  const status={seatBudget:state,stock:0,rate:12}
  assert.equal(limit(18,status),13)
  assert.equal(status.seatBudget.adjusted,13)
})
test('new level, missing ticks or no in-range workers invalidate old pressure',()=>{
  for(const [offset,level,n] of [[1,6,20],[2,5,20],[1,5,0]]){
    const s=observeWindows([8,8])
    observe(s,s.last+offset,level,n,n,0,s.progress)
    assert.equal(target(18,s,0,10),18)
  }
})
test('count only in-range WORK, with no cuts in early or crisis states',()=>{
  const state={},game={time:0}
  const runtime=vm.runInNewContext('('+sample.toString()+')',{observe,WORK:'work',RESOURCE_ENERGY:'energy',Memory:{v13e:state},Game:game})
  const sp={room:{controller:{level:2,progress:0}}}
  const worker=(role,near)=>({memory:{role},store:{},pos:{inRangeTo:()=>near},getActiveBodyparts:()=>5})
  const crew=[worker('u',true),worker('w',false),worker('c',true)]
  runtime(sp,crew,{mode:'economy',stock:0})
  sp.room.controller.level=4
  runtime(sp,crew,{mode:'emergency',stock:0})
  assert(!state.seatBudget)
  for(game.time=1;game.time<=2;game.time++)runtime(sp,crew,{mode:'expand',stock:0})
  assert.equal(state.seatBudget.work,5)
  assert.equal(state.seatBudget.dry,5)
})
test('compile both phases of A without modifying campaign, hauling, or the original modules',()=>{
  const game=require('../../p/match.cjs').match(395811771,0,'P')
  const a=require('../challenger.cjs').apply(game.modules[game.candidate],'A')
  const before={...a},m=apply(a)
  assert.deepEqual(a,before)
  const changed=Object.keys(m).filter(k=>m[k]!==a[k]).sort()
  assert.deepEqual(changed,['economy','he_economy','he_u16scale','seatBudget','u16scale'])
  for(const k of changed)new vm.Script(m[k])
  assert.throws(()=>apply(m))
})
test('audit uses six complete pairs and 120 equal windows',()=>{
  assert.deepEqual(recorded.rows.map(r=>[r.seed,r.v]),seeds.flatMap(s=>[[s,'O'],[s,'P']]))
  assert.deepEqual(combine(recorded.rows),recorded.total)
  assert.equal(recorded.total.windows,120)
  assert.equal(recorded.total.frames,12000)
  assert(recorded.total.usedWork<=recorded.total.rangeWork)
  assert(recorded.total.rangeWork<=recorded.total.workTicks)
})

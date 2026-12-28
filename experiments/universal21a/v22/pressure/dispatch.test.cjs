'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {arms,select}=require('./dispatch.cjs')
const {build,dispatchJobs}=require('./trials.cjs')
test('count first failed gates once, with overlaps reported separately',()=>{
  const {count,compare}=require('./dispatch-report.cjs')
  const frame=(tick,block)=>({tick,towers:[],refill:{deficit:100,dispatch:block&&{block,loaded:2,out:2,free:1,prior:true}}})
  const d={frames:[frame(1,'budget'),frame(2,'assigned'),frame(3),frame(4,'assigned')],clock:{raid:4}}
  const s=count(d)
  assert.equal(s.ticks,3)
  assert.equal(s.skipped,1)
  assert.equal(s.budget,1)
  assert.equal(s.assigned,1)
  assert.equal(s.interrupted,1)
  assert.equal(s.blockedWithTruck,1)
  assert.equal(compare(d,d),0)
  const other=structuredClone(d)
  other.frames[2].upgrades=1
  assert.equal(compare(d,other),3)
})
function pick(arm,{now=100,bank=400,threats=0,energy=250,target=800,need=20,protect=false,out=true,
    cargo=300,last=false,until=105}={}){
  const tower={id:'a',pos:{x:5,y:5},store:{energy}}
  const defense={refill:[{tower}],status:{threats,towerTarget:target}}
  const sp={room:{energyAvailable:bank,name:'H'}}
  const truck={store:{energy:cargo},pos:{x:6,y:6},room:sp.room,memory:{out,...(last?{tower:'a',dispatchAt:99,dispatchUntil:until}:{})}}
  const chosen=select(arm,defense,[truck],protect?truck:null,need,sp,now,'energy')
  return {assigned:chosen===truck,...defense.status.dispatch}
}
test('same baseline, intervention isolated to both tower dispatchers',()=>{
  const base=build('Rally4')
  assert.equal(dispatchJobs.length,32)
  for(const arm of arms){
    const m=build(arm)
    assert.deepEqual(Object.keys(base).filter(k=>m[k]!==base[k]),['defense','he_defense'])
    for(const key of ['defense','he_defense'])new Function('module','require',m[key])
  }
})
test('trace preserves the original threshold, urgency and protection rules',()=>{
  for(const bank of [200,299,300,649,650,800])for(const energy of [10,99,100,250,400,500])
    for(const need of [0,100])for(const threats of [0,1])for(const protect of [true,false]){
      const original=!!(threats&&energy<100||!protect&&(need===0&&bank>=300||bank>=650&&energy<400))
      assert.equal(pick('Trace',{bank,energy,need,threats,protect}).assigned,original)
    }
})
test('one budget change and one time-limited commitment are independent',()=>{
  assert.deepEqual(arms.map(a=>pick(a).assigned),[false,true,false,true])
  assert.deepEqual(arms.map(a=>pick(a,{last:true,bank:90,protect:true}).assigned),[false,false,true,true])
  for(const arm of arms){
    assert.equal(pick(arm,{bank:90,last:true,until:99}).block,'bank')
    assert.equal(pick(arm,{bank:90,last:true,now:102}).block,'bank')
    assert.equal(pick(arm,{bank:800,cargo:0}).block,'empty')
    assert.equal(pick(arm,{bank:800,out:false}).block,'loading')
    assert.equal(pick(arm,{bank:800,protect:true}).block,'protected')
    assert(!pick(arm,{target:250,energy:200,last:true}).assigned)
    assert(!pick(arm,{bank:649,energy:550}).assigned)
  }
})

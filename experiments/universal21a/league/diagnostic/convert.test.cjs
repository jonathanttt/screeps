'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {observe,capacity,target}=require('./convert-policy.js')
const {map,select}=require('./dock-flow.js')
const {patch}=require('./convert-build.cjs')
const {tally}=require('./conversion.cjs')
global.ENERGY_DECAY=1000
test('pay only for sustained reachable backlog, not queues or downstream excess',()=>{
  const f={i:0,delivery:30},line={}
  global.Memory={conversion:{lines:[line],boosts:0}}
  global.Game={time:100}
  function feed(t,n,q,stock){for(let i=t;i<t+100;i++)observe(line,i,n,q,stock);Game.time=t+99}
  feed(1,1300,0,0)
  assert.equal(capacity(f,18),20)
  assert.equal(capacity(f,23),23)
  feed(101,1300,2,0)
  assert.equal(capacity(f,18),18)
  feed(201,1300,0,550)
  assert.equal(capacity(f,18),18)
  feed(301,1300,0,20)
  Game.time++
  assert.equal(capacity(f,18),18)
  observe(line,600,1900,0,20)
  assert.equal(line.extra,0)
})
test('upgrade workforce depends on sufficient feed and cashflow within the strategic cap',()=>{
  assert.equal(target(15,16,25,21.3,397,11.32,500,false),20)
  assert.equal(target(15,16,15,21.3,397,11.32,500,false),15)
  assert.equal(target(15,16,25,21.3,397,11.32,500,true),15)
  assert.equal(target(15,16,25,21.3,20,11.32,500,false),15)
  assert.equal(target(15,16,25,16,397,11.32,500,false),15)
})
test('dock load is weighted by WORK and excludes workers still in transit',()=>{
  assert.equal(select([3,15],[100,130],[8,9],0,false,150),1)
  assert.equal(select([3,15],[100,130],[8,9],0,true,150),0)
  assert.equal(select([3,15],[100,130],[2,9],0,false,150),0)
  assert.equal(select([0,0],[0,0],[5,3],1,false,150),1)
  global.Memory={}
  global.RESOURCE_ENERGY='energy';global.WORK='work'
  const people=[true,false].map((ready,slot)=>({memory:{slot},store:{energy:0},getActiveBodyparts:()=>5,
    pos:{isNearTo:()=>ready,inRangeTo:()=>ready}}))
  const route=map(people,[{},{}],[{bay:0},{bay:1}],[null,{amount:484}],{})
  assert.equal(route({pos:{getRangeTo:()=>4}},1,false,150),0)
  assert.equal(Memory.dockFlow.orphan,1)
})
test('work capacity survives missing per-part hits in engine observer projection',()=>{
  let seen
  const read=tally('W1N1',[],[6,5],0,row=>seen=row)
  read({tick:250,owner:()=>0,logs:[],result:{},mem:[{creeps:{C:{role:'u'}}}],
    C:{WORK:'work'},all:[{_id:'1',type:'creep',name:'C',room:'W1N1',x:5,y:5,
      store:{energy:0},body:[{type:'work'},{type:'work',hits:0}]}]})
  assert.equal(seen.empty,1)
  assert.equal(seen.format,2)
})
test('land only after the same loaded truck bounces out and back',()=>{
  const {retry}=require('./return-policy.js')
  const h={}
  assert.equal(retry(h,1,'A','A',true,300),false)
  assert.equal(retry(h,2,'A','B',true,300),false)
  assert.equal(retry(h,3,'A','A',true,300),true)
  assert.equal(retry(h,4,'A','A',false,300),false)
  assert.equal(retry(h,5,'A','A',true,300),false)
  assert.equal(retry(h,6,'A','B',true,0),false)
  assert.equal(retry(h,7,'A','A',true,150),false)
})
test('a shorter fork cannot win by unused changes, noise, sacrificing revenue or losing the second seat',()=>{
  const {verdict}=require('./convert-report.cjs')
  function run(extra={},trigger=1){
    return verdict(['W1N1','W2N2'].map(home=>({home,slot:8000,repeatDelta:{upgrades:50,net:10},
      rows:[{arm:'Return',trigger}],delta:[{arm:'Return',upgrades:100,net:10,lost:0,rival:20,...(home==='W2N2'?extra:{})}]})),'Return')
  }
  assert(run().qualified)
  assert(!run({rival:101}).qualified)
  assert(!run({upgrades:0}).qualified)
  assert(!run({net:-31}).qualified)
  assert(!run({},0).qualified)
  assert(!run({lost:1}).qualified)
  assert(!verdict([{slot:8000}],'Return').qualified)
})
test('Long source is unchanged and four-player treatments affect separate modules',()=>{
  const {r,job}=require('./pursuit.cjs').build(5,'Long')
  const m=r.modules[job.seat]
  assert.equal(patch(m,'Repeat'),m)
  const landing=patch(m,'Return')
  assert(landing.he_u18remote.includes("require('return').land"))
  assert.equal(landing.he_u18adaptive,m.he_u18adaptive)
  for(const arm of ['Drain','Spend','Dock']){
    const b=patch(m,arm)
    for(const k of Object.keys(m).filter(k=>m[k]!==b[k])){
      assert.match(k,/^(he_)?(u16scale|u18adaptive)$/)
      if(arm==='Spend')assert(k.endsWith('u16scale'))
      if(arm==='Dock')assert(k.endsWith('u18adaptive'))
    }
    assert.notDeepEqual(m,b)
  }
})

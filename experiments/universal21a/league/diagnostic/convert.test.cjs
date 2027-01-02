'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {observe,capacity,target}=require('./convert-policy.js')
const {map,select}=require('./dock-flow.js')
const {patch}=require('./convert-build.cjs')
const {tally}=require('./conversion.cjs')
global.ENERGY_DECAY=1000
test('net to upgrades substitutes crossing, preserves the unexplained residual, and counts erosion once',()=>{
  const {balance}=require('./convert-account.cjs')
  const a=balance({cash:3,ground:{mine:5}},{cash:10,in:51,out:30,ground:{mine:1},decay:{mine:10,ctrl:2}},
    {delivered:16,net:40,upgrades:28})
  assert.deepEqual(a,{stock:7,floor:-4,erosion:12,crossing:21,correction:5,residual:2})
})
test('a favorable result from one early checkpoint cannot qualify for the long match',()=>{
  const {verdict}=require('./convert-report.cjs')
  const rows=['W1N1','W2N2'].map(home=>({home,slot:3500,repeatDelta:{upgrades:0,net:0},
      rows:[{arm:'Flow',trigger:1}],delta:[{arm:'Flow',upgrades:500,net:40,lost:0,rival:10}]}))
  assert.equal(verdict(rows,'Flow').reason,'incomplete')
  assert.equal(verdict([...rows,...rows],'Flow').reason,'incomplete')
  assert(verdict([...rows,...rows.map(r=>({...r,slot:8000}))],'Flow').qualified)
})
test('decay projection and full load are preserved for a sweep',()=>{
  const {loss,select}=require('./sweep-policy.js')
  for(let n=0;n<=6500;n+=7)for(const t of [0,5,20,35,1500]){
    let left=n
    for(let k=0;k<t;k++)left-=Math.ceil(left/1000)
    assert.equal(loss(n,t,1000),n-left)
  }
  const piles=[{amount:1400},{amount:1080},{amount:45}]
  assert.equal(select(piles,200,20,1000),piles[1])
  assert.equal(select(piles,3000,20,1000),piles[0])
  assert.equal(select(piles,45,5,1000),piles[2])
  assert.equal(select([],200,20,1000),undefined)
  const {r,job}=require('./pursuit.cjs').build(7,'Long')
  const m=r.modules[job.seat],s=patch(m,'Sweep')
  assert.deepEqual(Object.keys(m).filter(k=>s[k]!==m[k]).sort(),['he_u18adaptive','u18adaptive'])
  assert.equal(s.u16scale,m.u16scale)
})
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
  const mix=patch(m,'Flow')
  assert.deepEqual(mix,patch(patch(m,'Dock'),'Spend'))
  for(const p of ['','he_']){
    assert.equal(mix[p+'u16scale'],patch(m,'Spend')[p+'u16scale'])
    assert.equal(mix[p+'u18adaptive'],patch(m,'Dock')[p+'u18adaptive'])
    assert.equal(mix[p+'u18remote'],m[p+'u18remote'])
  }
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

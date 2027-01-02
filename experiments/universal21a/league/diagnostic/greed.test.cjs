'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const greed=require('./greed-policy.js')
const {build}=require('./pursuit.cjs')
const rows=require('./pursuit-Greed-lock.json'),ref=require('./pursuit-Long-lock.json')
test('probe separates sole blockers from overlapping reasons and excludes staffed lines',()=>{
  const trace=require('./growth-trace.cjs').trace
  const probe=Function('Memory','return '+trace.toString())
  const mem={},record=probe(mem)
  const data={now:3000,cap:700,info:{ctrl:{}},d:{cycle:100},receipt:{total:1800,last:2840},
    funds:2000,ready:true,policy:'open',reach:true,power:0,hold:false,local:true,
    contested:false,expand:false,price:true,minerDue:true,available:700}
  record({...data,minerDue:false})
  record({...data,policy:'hold'})
  record({...data,policy:'hold',power:2})
  record({...data,expand:true})
  const c=mem.growthTrace.all
  assert.equal(c.visible,4)
  assert.equal(c.missing,3)
  assert.equal(c.only_policy,1)
  assert.equal(c.fail_policy,2)
  assert.equal(c.fail_enemies,1)
  assert.equal(c.eligible,1)
  assert.equal(c.liquid,1)
  assert.deepEqual(build(1,'Probe').job,require('./pursuit-Probe-lock.json')[0])
})
test('two individually unprofitable sources can jointly afford one CLAIM',()=>{
  const r={quality:.9,cycle:100,diggers:[{work:3,life:900}],cars:[{payload:600,life:900}]}
  assert.equal(greed.quote([r],40).gain,-200)
  assert.deepEqual(greed.quote([r,r],40),{idx:0,gain:250})
  for(const change of [{cars:[{payload:600,life:140}]},{diggers:[]},{cars:[{payload:500,life:900}]},{quality:.1}])
    assert(greed.quote([r,{...r,...change}],40).gain<0)
})
test('a parallel expedition requires funding, route safety and a head start',()=>{
  const x={safe:true,time:60,cycle:105,net:900,funded:1400,cost:1000,firstPair:true,paid:800}
  assert(greed.launch(x))
  for(const patch of [{net:0},{safe:false},{time:59},{firstPair:false},{funded:999},{cycle:180},{paid:1800}])
    assert(!greed.launch({...x,...patch}))
})
test('an extra truck requires room for more production and supply to cover its cost',()=>{
  const x={cycle:100,payload:300,cargo:500,work:5,steps:45,price:600}
  assert(greed.fleet(x)>300)
  assert.equal(greed.fleet({...x,cargo:980}),0)
  assert.equal(greed.fleet({...x,work:2}),0)
  const q={src:{cost:40},receipt:{total:2000,last:480},info:{ctrl:{cost:40}},cycle:85,now:600,cap:700,safe:true,credits:2700}
  assert(greed.scale(q))
  for(const patch of [{receipt:null},{now:1600},{safe:false},{credits:750},{cap:600}])assert(!greed.scale({...q,...patch}))
})
test('eight locked seats preserve all actors except the challenger',()=>{
  assert.equal(rows.length,8)
  assert.equal(new Set(rows.map(x=>x.normalized[3])).size,1)
  for(const [i,j] of rows.entries()){
    const a=ref[i]
    for(const k of ['terrain','seed','home','rotation','roles','ticks','seat','index'])assert.deepEqual(j[k],a[k])
    assert.equal(j.ticks,20000)
    for(const [p,h] of j.hashes.entries())assert.equal(h===a.hashes[p],p!==j.seat)
    assert.deepEqual(build(j.index,'Greed').job,j)
  }
})

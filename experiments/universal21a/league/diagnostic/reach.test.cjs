'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {launch,direct,alternate}=require('./reach-policy.js')
const {recovery,group,arms}=require('./reach-report.cjs')
const {build}=require('./reach.cjs')
const base={open:true,unsafe:false,adjacent:true,charge:300,homeWork:6,covered:true,
  cars:2,invested:0,gain:1,role:'rm'}
test('forward funding never removes the local floor or pays for a third unit',()=>{
  assert(launch(base))
  for(const patch of [{open:false},{unsafe:true},{covered:false},{adjacent:false},{charge:301},
    {homeWork:5},{cars:1},{invested:300},{gain:0},{role:'rc'},{role:'rv'}]){
    assert(!launch({...base,...patch}))
  }
  const car={...base,role:'rc',invested:300}
  assert(launch(car))
  assert(!launch({...car,capacity:1}))
  assert(!launch({...car,invested:600}))
})
test('fast miner only replaces safe long-range starters',()=>{
  const s={cost:32,steps:25}
  assert(direct(s,300,true,0))
  assert(!direct({...s,cost:31},300,true,0))
  assert(!direct({...s,steps:0},300,true,0))
  assert(!direct(s,350,true,0))
  assert(!direct(s,300,false,0))
  assert(!direct(s,300,true,1))
})
test('after a loss give priority only to a fresh profitable alternative',()=>{
  const a={...base,lossAge:299,since:500,ready:true,homeWork:8,fresh:true,tried:false,gain:601,route:'E1S1',hit:'W2S2'}
  assert(alternate(a))
  for(const patch of [{lossAge:-1},{lossAge:300},{since:499},{ready:false},{homeWork:7},{fresh:false},
    {unsafe:true},{tried:true},{gain:600},{route:a.hit}])assert(!alternate({...a,...patch}))
})
test('four-seat permutations have one policy per arm and unchanged rivals',()=>{
  for(const arm of arms.slice(1)){
    const jobs=require('./reach-'+arm+'-lock.json')
    assert.equal(new Set(jobs.map(j=>j.normalized[3])).size,1)
    assert.equal(new Set(jobs.map(j=>j.index)).size,8)
    for(const lock of jobs){
      const ref=require('./anchor-lock.json')[lock.index]
      assert.deepEqual(lock.normalized.slice(0,3),ref.normalized.slice(0,3))
      assert.deepEqual(lock.roles,ref.roles)
      assert.equal(lock.terrain,ref.terrain)
      assert.equal(lock.seat,ref.roles[3])
    }
    // Check the actual installed role code, including the alternate runtime.
    const {r,job}=build(6,arm)
    assert.deepEqual(job,jobs.find(j=>j.index===6))
    const mods=r.modules[job.seat]
    for(const name of ['u18remote','he_u18remote']){
      assert.equal(mods[name].includes('push.launch(ctx)'),arm!=='Stride')
      assert.equal(mods[name].includes("require('reach').direct("),arm!=='Launch')
    }
  }
})
test('no recovery data beyond the common T4000 horizon',()=>{
  const d=n=>({frames:Array.from({length:90},(_,i)=>({tick:i*50,flow:[{delivered:10*i}],
    switchI:{league:[{anchor:{relieved:i>=n?1:0}}]}}))})
  assert.equal(recovery(d(81),0),null)
  assert.deepEqual(recovery(d(80),0),{t:4000,delay:null,after:null})
  assert.deepEqual(recovery(d(70),0),{t:3500,delay:50,after:100})
})
test('a score lead alone cannot pass the map gate',()=>{
  const mock=(variant,i)=>({variant,stages:[{score:variant==='Anchor'?101:120,lost:i===3?4:2}],
    won:true,twenty:true,early:i===0||variant==='Anchor'?0:1,fast:0,shift:0,
    credit:100,mining:10,delivery:50,rcl2:5,tail:i===2?70:110,
    peers:[{score:100,tail:90},{score:110,tail:85},{score:99,tail:80}]})
  const rows=arms.map(mock)
  assert.deepEqual(group([{rows}]).map(r=>r.pass),[false,true,false,false])
  rows[1].early=0
  assert.equal(group([{rows}])[1].pass,false)
})

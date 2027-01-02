'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {race}=require('./tempo-policy.js')
test('protect early RCL, short or absent shields, staffing and active emergencies',()=>{
  const room={controller:{safeMode:5001,level:3},energyCapacityAvailable:450}
  assert(race(room,false,{},{}))
  for(const j of [{due:'m'},{hold:true},{floor:true},{coverBid:true}])assert(!race(room,false,j,{}))
  assert(!race(room,true,{},{}))
  assert(!race(room,false,{},{decision:{mode:'emergency'}}))
  assert(!race(room,false,{},{wartime:{blockRemote:true}}))
  for(const controller of [{level:3},{level:3,safeMode:5000},{level:2,safeMode:14000}])
    assert(!race({...room,controller},false,{},{}))
  assert(!race({...room,energyCapacityAvailable:700},false,{},{}))
})
test('Guard and Tempo use the same seed, enemies, seat, entry and armed bodies',()=>{
  const {r,job}=require('./pursuit.cjs').build(3,'Guard')
  const m=r.modules[job.seat],patch=require('./tempo.cjs').patch(m)
  assert.deepEqual(Object.keys(patch).filter(k=>patch[k]!==m[k]).sort(),['dx','he_infra','infra','tempo'])
  for(const name of ['infra','he_infra']){
    assert.match(patch[name],/tempo"\).defer/)
    assert.match(patch[name],/const target = towerSite \|\| ext/)
  }
  const other=require('./pursuit-Tempo-lock.json').find(j=>j.index===job.index)
  require('./greed-report.cjs').paired(job,other)
  assert.equal(other.hashes[job.seat],require('../four/map.cjs').hash(patch))
  assert.equal(other.ticks,20000)
})

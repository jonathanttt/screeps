'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {plan,protect,build}=require('./anchor-opening.cjs')
test('changing miner role changes escort eligibility even with identical enemies and positions',()=>{
  // Stop the actual campaign module at the bid boundary. No other raid,
  // infrastructure request, grudge, or rally is present in this example.
  const {r,job}=build('Anchor',1)
  const src=r.modules[job.p].block
  const bindings={
    siege:{settle(){},observe(){return []},prize:()=>0,extra:()=>0,raid:0},
    dx:{sample(){}},picket:{mark(){}},wedge:{plan:()=>null,rally(){}}
  }
  const room={name:'remote',find:()=>[{getActiveBodyparts:k=>+(k==='attack')}]}
  const game={time:900,rooms:{remote:room},map:{describeExits:()=>({north:room.name})}}
  function bids(role,watch=null){
    const miner={memory:{remote:true,role},room,pos:{getRangeTo:()=>2},getActiveBodyparts:()=>0}
    const mod={},memory={v13eStatus:{remote:{target:watch}}}
    const types=['RANGED_ATTACK','ATTACK','WORK','CARRY','CLAIM','FIND_HOSTILE_CREEPS']
    const code=src.replace(' function survey(self){',' return bids\n function survey(self){')
    new Function('module','require','Game','Memory',...types,code)(
      mod,k=>bindings[k],game,memory,...types.map(k=>k.toLowerCase()))
    return mod.exports({room:{name:'home'}},null,null,{},[miner])
  }
  assert.equal(bids('rm')[0].tag,'escort')
  assert.equal(bids('rm')[0].urgent,true)
  assert.deepEqual(bids('injured'),[])
  // A watched route still gets coverage, without the personal proximity bonus.
  assert.equal(bids('injured',room.name)[0].tag,'escort')
  assert.equal(bids('injured',room.name)[0].urgent,false)
})
test('opening repeats preserve all opponents and fixed seats',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./anchor-opening-lock.json'))
  for(const a of jobs.slice(0,4)){
    const b=jobs.find(j=>j.arm===a.arm&&j.repeat===2)
    assert.deepEqual(a.hashes,b.hashes)
    assert.equal(a.home,'W4N4')
  }
  assert.equal(new Set(jobs.map(j=>j.hashes[j.p])).size,4)
})
test('Shell changes order only for eligible remote miners and leaves a final MOVE',()=>{
  const small=['work','work','carry','move']
  assert.deepEqual(protect(small),small)
  for(let n=2;n<=6;n++){
    const body=[...Array(n).fill('work'),'carry','move','move']
    const output=protect(body)
    assert.deepEqual(output.slice(-2),['work','move'])
    assert.deepEqual(output.slice().sort(),body.slice().sort())
  }
  const {r,job}=build('Shell',1)
  for(const moduleName of ['u18remote','he_u18remote']){
    assert.match(r.modules[job.p][moduleName],/role==='rm'\?require\('protect'\)\(body\):body/)
  }
})

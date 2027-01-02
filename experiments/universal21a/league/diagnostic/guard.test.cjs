'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {hardSeats,tasks}=require('./guard-report.cjs')
const {build}=require('./pursuit.cjs')
test('all four targets lost to the top opponent with all three prior policies',()=>{
  assert.deepEqual(hardSeats(),[1,3,4,7])
  assert.throws(()=>tasks([0]))
  assert.equal(tasks(hardSeats()).length,4)
})
test('Guard is the treatment from the escort fork plus a birth tag',()=>{
  for(const index of hardSeats()){
    const {r,job:j}=build(index,'Guard')
    assert.deepEqual(j,require('./pursuit-Guard-lock.json').find(g=>g.index===index))
    const old=build(index,'Clear').r.modules[j.seat],m=r.modules[j.seat]
    assert.deepEqual(Object.keys(m).filter(k=>m[k]!==old[k]).sort(),['block','desk'])
    assert.equal(m.desk,require('./escort.cjs').apply(old,'Medic').desk)
    assert(m.block.includes('memory.guard600=true'))
    assert.equal(j.ticks,20000)
  }
})

'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {prepare,parse,build,variants}=require('./duel.cjs')
test('swaps policies, never spawn sides, on identical terrain',()=>{
  for(const key of variants){
    const ab=prepare(11989,key+'-rush'),ba=prepare(11989,'rush-'+key)
    const same=prepare(11989,key+'-'+key)
    assert.deepEqual(ab.players[0],same.players[0])
    assert.deepEqual(ba.players[1],same.players[1])
    assert.deepEqual(ab.modules[0],same.modules[0])
    assert.deepEqual(ba.modules[1],same.modules[1])
    assert.deepEqual(ab.world,ba.world)
  }
})
test('runner separates central possession and accepts a switching policy on either side',()=>{
  const src=build()
  assert.match(src,/holders\[4\]===i/)
  assert.match(src,/plans.some\(p=>p.targets\)/)
  assert.throws(()=>parse('11989-bad-open'))
  assert.deepEqual(parse('11989-v10center-rush'),{seed:11989,mode:'v10center-rush'})
  new Function(src)
})

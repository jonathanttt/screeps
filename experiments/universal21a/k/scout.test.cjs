'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {match}=require('./scenarios.cjs')
test('Scout only disables interceptor bidding, with identical terrain, rivals and seat',()=>{
 for(const [i,seed] of [717435,506978,673934].entries()){
   const a=match(seed,i,'Block_standard'),b=match(seed,i,'Scout_standard')
   const c=a.candidate
   assert.equal(c,b.candidate)
   assert.deepEqual(a.world.terrain,b.world.terrain)
   assert.deepEqual(a.players.map(p=>p.spawn),b.players.map(p=>p.spawn))
   assert.notEqual(a.players[c].hash,b.players[c].hash)
   a.modules[c].block=a.modules[c].block.replace('let b=count<4?bids.sort(rank)[0]:null','let b=null')
   assert.deepEqual(a.modules,b.modules)
 }
})

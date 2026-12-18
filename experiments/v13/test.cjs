'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {prepare,variants}=require('./plan.cjs')

test('v13 builds valid identical AI modules across both seats and preserves V9/V10 world geometry',()=>{
  for(const variant of variants){
    for(const seed of [41019,59366,11989]){
      const orig=require('../v10/plan.cjs').prepare(seed,'open','flow')
      const g=prepare(seed,'open',variant)
      assert.deepEqual(g.world,orig.world)
      assert.equal(g.players.length,2)
      for(const [k,v] of Object.entries(g.modules[0])){
        new Function(v)
        if(k!=='plan')assert.equal(v,g.modules[1][k])
      }
      assert(!g.modules[0].hub,'v13 prunes hub handoff module')
      assert(g.modules[0].adaptive.includes('scale.planSpawn'))
      if(g.modules[0].delivery)assert(g.modules[0].adaptive.includes("require('delivery').dispatch"))
      else assert(g.modules[0].adaptive.includes('scale.fillEnergy'))
      assert(g.modules[0].infra.includes('level>=3?8:level===2?5'))
    }
  }
})

'use strict'
const assert=require('node:assert/strict')
const base=require('../v14/plan.cjs')
const seeds=[906579,269994],variants=['v14b','v15']
function prepare(seed,mode,variant){
  assert(seeds.includes(seed)&&variants.includes(variant)&&mode==='open')
  const game=base.prepare(seed,mode,'v14b')
  if(variant==='v15'){
    for(const [i,bot] of game.modules.entries()){
      const p=game.players[i]
      require('./evac/install.cjs').install(bot,p)
      require('./budget/install.cjs').install(bot,p)
    }
  }
  return game
}
module.exports={prepare,seeds,variants}

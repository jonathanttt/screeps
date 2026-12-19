'use strict'
const v14=require('../v14/plan.cjs')
const {configs}=require('./policy/grid.cjs')
const variants=['v14b',...Object.keys(configs)]
function prepare(seed,mode='open',variant='v14b'){
  if(!variants.includes(variant))throw Error('Unknown variant '+variant)
  const game=v14.prepare(seed,mode,'v14b')
  if(variant!=='v14b')for(const bot of game.modules)require('./policy/install.cjs').install(bot,configs[variant])
  return game
}
module.exports={variants,configs,prepare}

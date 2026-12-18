'use strict'
// Follow-up on previously inspected data. Never imported by the blind runner.
const assert=require('node:assert/strict')
const base=require('./plan.cjs')
const trials=[839711,269994]
const versions=['lines']
const from=`      const rank=d=>allocation[d.f.i]/scale.targetCarry(d.f,reservedNow) - d.stored/650 +
        (d.src && !d.src.energy && !d.stored ? .4:0) + (m.field===d.f.i?0:.08)`
const to=`      const rank=d=>{
        const quota=scale.targetCarry(d.f,reservedNow)
        let extra=0
        if(controller.level>=3&&d.src){
          const dropped=d.f.j?d.src.room.find(FIND_DROPPED_RESOURCES):piles
          const stock=dropped.reduce((n,p)=>n+(p.resourceType===E&&p.pos.inRangeTo(d.f.pos,1)?p.amount:0),0)
          // A full 300-unit load is a normal buffer. Only the surplus
          // affects routing, bounded to three additional truck-load shares.
          extra=Math.min(18,Math.max(0,stock-300)/75)
        }
        return allocation[d.f.i]/(quota+extra)-d.stored/650+
          (d.src && !d.src.energy && !d.stored && !extra ? .4:0) + (m.field===d.f.i?0:.08)
      }`
function prepare(seed,mode,variant){
  assert(versions.includes(variant)&&trials.includes(seed))
  const game=base.prepare(seed,mode,'v14b')
  for(const bot of game.modules){
    assert.equal(bot.adaptive.split(from).length,2)
    bot.adaptive=bot.adaptive.replace(from,()=>to)
  }
  return game
}
module.exports={prepare,variants:versions,trials,from,to}

'use strict'
// A and B stay frozen. Change only guard survival for the next experiment.
const assert=require('node:assert/strict')
function apply(modules){
  let block=modules.block,desk=modules.desk
  function change(text,before,after){
    assert.equal(text.split(before).length,2,'missing or ambiguous guard rule')
    return text.replace(before,()=>after)
  }
  block=change(block,`if(c.spawning||!part(c,RANGED_ATTACK))continue
   require('desk').medic(c,force)`,`if(c.spawning)continue
   require('desk').medic(c,force)
   if(!part(c,RANGED_ATTACK)){
     if(part(c,HEAL)&&part(c,MOVE))require('desk').regroup(c,visible[c.room.name]?.enemies||[])
     continue
   }`)
  // At high damage a soldier needs both HEAL and one working MOVE.
  block=change(block,`...Array(count+healers+armor).fill(MOVE),...Array(count).fill(RANGED_ATTACK),...Array(healers).fill(HEAL)`,
    `...Array(count+healers+armor-Number(!!healers)).fill(MOVE),...Array(count).fill(RANGED_ATTACK),...(healers?[MOVE]:[]),...Array(healers).fill(HEAL)`)
  desk=change(desk,'let target=c, deficit=c.hitsMax-c.hits',
    `if (c.hits<c.hitsMax&&!c.getActiveBodyparts(RANGED_ATTACK)){c.heal(c);return}
  let target=c, deficit=c.hitsMax-c.hits`)
  return {...modules,block,desk}
}
module.exports={apply}

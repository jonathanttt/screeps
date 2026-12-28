'use strict'
const assert=require('node:assert/strict')
// Preserve the dispatcher and share unit history across F/E transitions.
function apply(restore,screen=false){
  const result={...restore}
  for(const prefix of ['','he_']){
    const main=prefix?'he_main':'hf_main'
    const input={defense:restore[prefix+'defense'],wartime:restore[prefix+'wartime'],main:restore[main]}
    const patched=screen?require('./micro/patch.cjs').apply(input):require('./tower.cjs').apply(input)
    result[prefix+'defense']=patched.defense
    result[prefix+'wartime']=patched.wartime
    result[main]=patched.main
    if(screen)for(const key of ['commands','tactics','exitPlan']){
      if(prefix)assert.equal(result[key],patched[key])
      result[key]=patched[key]
    }
  }
  assert.equal(result.main,restore.main)
  return result
}
// Threat memory follows the room's defense record across F/E transitions.
// An unarmed scout must not activate the reserve. A nearby military contact
// may disappear when the last observer evacuates, so retain that warning.
function warning(now,previous,attackers,front){
  return attackers||front ? now+150 : (previous>now?previous:0)
}
function responsive(base){
  const result=apply(base,true)
  for(const name of ['defense','he_defense']){
    const hook='  const guard = (function targets('
    assert.equal(result[name].split(hook).length,2)
    result[name]=result[name].replace(hook,`  const front = Object.values(Game.rooms).some(r=>
    r.name!==room.name && r.find(FIND_MY_CREEPS).some(c=>c.memory.remote) &&
    r.find(FIND_HOSTILE_CREEPS).some(c=>!ally(c)&&!c.spawning&&(active(c,ATTACK)||active(c,RANGED_ATTACK))))
  status.warning=(${warning.toString()})(Game.time,prior?.warning,attackers.length,front)
  const guard = !status.warning ? {tower:250} : (function targets(`)
  }
  return result
}
module.exports={apply,responsive,warning}

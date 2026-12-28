'use strict'
const assert=require('node:assert/strict')
// Outside the observation window is the explicit no-contact condition.
// The bot never receives these clocks or the room fixture.
const quiet=901
const clocks={
  sudden:{screen:quiet,raid:531},silent:{screen:quiet,raid:668},
  brief:{screen:517,raid:552},feint:{screen:161,raid:quiet},calm:{screen:quiet,raid:quiet},
}
const arms=['Yield4','Shield','Trace','Grant','Relay','RallyShield']
const jobs=Object.keys(clocks).flatMap(trial=>arms.map(arm=>({arm,trial})))
function reserve(level,safe,cooldown,stock){
  return level>=6&&safe<=250&&cooldown>safe&&stock>=1800?500:250
}
function apply(m){
  const out=require('./dispatch.cjs').apply(m,'Relay')
  const hook='!status.warning ? {tower:250}'
  for(const k of ['defense','he_defense']){
    assert.equal(out[k].split(hook).length,2)
    out[k]=out[k].replace(hook,`!status.warning ? {tower:(${reserve})(room.controller.level,room.controller.safeMode||0,room.controller.safeModeCooldown||0,room.storage?.my?room.storage.store[E]:0)}`)
  }
  return out
}
module.exports={arms,clocks,jobs,reserve,apply}

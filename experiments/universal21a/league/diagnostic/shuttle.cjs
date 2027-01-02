'use strict'
const assert=require('node:assert/strict')
// Compare the remaining distances of a loaded local vehicle. A new
// nonessential order should not reverse a nearly completed delivery.
function finish(level,base,dock,emergency,workers,cargo){
  return level>=2&&!!workers&&cargo>0&&!emergency&&base>=8&&dock+4<base
}
function patch(m){
  for(const key of ['u18adaptive','he_u18adaptive']){
    const mark='      if (need > 0 && cargo && !firstUpgrade && tr !== protectedTruck) {'
    assert.equal(m[key].split(mark).length,2)
    m[key]=m[key].replace(mark,`      const stay=(${finish.toString()})(controller.level,dist(tr.pos,base),
        bays[m.dock]?dist(tr.pos,bays[m.dock]):Infinity,
        war?.restart||war?.pause||Memory.v21i?.j?.floor||Memory.v13eStatus.defense?.deficit>0,
        workers.length,cargo)
      if(stay&&need>0)Memory.stayTicks=(Memory.stayTicks||0)+1
      if (!stay && need > 0 && cargo && !firstUpgrade && tr !== protectedTruck) {`)
    new Function('module','require',m[key])
  }
  return m
}
module.exports={finish,patch}

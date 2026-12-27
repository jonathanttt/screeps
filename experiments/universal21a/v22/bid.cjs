'use strict'
const assert=require('node:assert/strict')
// Experimental only. Plan the next tier from capacity, then let the same
// bank and the same ROI/defense gates decide whether to fund it.
function quote(){
  function ceiling(room,j,mode,state,now){
    const cash=room.energyAvailable
    if(room.energyCapacityAvailable<800||cash>=800||j.due||j.floor||j.hold||
       !['expand','economy'].includes(mode)||state?.retry>now)return cash
    // Isolate only the first step past 700. Never suppress a larger cash bid.
    return 800
  }
  function limit(room){
    return ceiling(room,Memory.v21i.j,Memory.v13eStatus.decision.mode,Memory.freightQuote,Game.time)
  }
  function track(state,tick,price,cash){
    if(price<=700||price<=cash)return null
    const start=state?.last===tick-1?state.start:tick
    if(tick-start>=24)return {retry:tick+51}
    return {start,last:tick}
  }
  function request(sp,role,price){
    const s=Memory.v13eStatus
    s.quote={role,price,cash:sp.room.energyAvailable}
    if(!sp.spawning&&price===800&&price>sp.room.energyAvailable){
      Memory.freightQuote=track(Memory.freightQuote,Game.time,price,sp.room.energyAvailable)
    }
  }
  return {ceiling,limit,track,request}
}
function apply(scale,restore=false){
  const m={...scale,quote:'module.exports=('+quote.toString().replaceAll('\r\n','\n')+')()'}
  // Only change the size of a proven line's incremental hauler. Preserve
  // reservations, mining, upgraders, combat, package and opening logic.
  for(const p of ['','he_']){
    const name=p+'u18remote'
    const gate="require('growth').truck(pairs,sp.room.energyAvailable,d.goal,cargo,"
    const commit="require('leanBank').body(body)"
    for(const key of [gate,commit])assert.equal(m[name].split(key).length,2)
    const limit=restore?"cargo>0?require('quote').limit(sp.room):sp.room.energyAvailable":"require('quote').limit(sp.room)"
    m[name]=m[name].replace(gate,"require('growth').truck(pairs,"+limit+",d.goal,cargo,")
      .replace(commit,commit+"\n if(role==='rc'&&reason==='scale')require('quote').request(sp,role,charge)")
  }
  return m
}
module.exports={quote,apply}

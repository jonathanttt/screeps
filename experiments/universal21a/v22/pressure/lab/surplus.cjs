'use strict'
const assert=require('node:assert/strict')
// Bank half of realized trial receipts exceeding the pilot's spawn bill,
// enough for at most two 3-WORK miners and two 4-pair trucks.
// Keep the high-water mark while that room is temporarily out of service.
function target(state,base){
  if(!state?.rooms)return base
  const i=state.rooms[state.secondary]
  if(i&&i.pilotPaid>0){
    const earned=Math.floor(((i.delivered||0)-i.pilotPaid)/2)
    state.pilotReserve=Math.min(1600,Math.max(earned,state.pilotReserve||0))
  }
  return base+(state.pilotReserve||0)
}
function apply(modules){
  const m=require('./frontier.cjs').apply(modules,'Split')
  const expression='return Math.max(1800, 4 * room.energyCapacityAvailable)'
  assert.equal(m.sustain.split(expression).length,2)
  m.sustain=m.sustain.replace(expression,'return ('+target.toString()+')(Memory.v13e?.outposts,Math.max(1800, 4 * room.energyCapacityAvailable))')
  new Function('module','require',m.sustain)
  return m
}
module.exports={apply,target}

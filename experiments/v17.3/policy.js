'use strict'
const {chooseTarget} = require('./tower.js')
const {decide} = require('./safe.js')
function plan({tick,controller,hostiles,assets,towers},options={}){
  const {aim='focus',protection='fallback',start=0}=options
  const ready=towers.filter(t=>!t.off&&t.hits>0&&t.store?.energy>=10)
  const selected=chooseTarget(ready,hostiles,aim)
  const firing=selected && tick>=start && !(controller.safeMode>tick)
  const advice=decide({tick,controller,hostiles,assets,towers:firing?ready:[],mode:protection})
  // Never treat a requested safe mode as active on this tick.
  return {...advice,shots:firing?ready.map(t=>[t._id,selected._id]):[]}
}
module.exports={plan}


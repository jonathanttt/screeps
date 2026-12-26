'use strict'
// Give a formerly productive route a faster scout. Ownership, reservation,
// visible danger, keeper and route checks remain mandatory.
const assert = require('node:assert/strict')
function apply(base) {
  const m=require('./tower.cjs').apply(base)
  const before='const delay = stop === \'passer\' ? 20 :'
  const priority="i.blocked === 'passer'"
  for (const [key,from,to] of [
    ['territory',before,before+"\n      stop === 'occupied' && info.source && info.delivered > 0 ? 125 :"],
    ['u18remote',priority,"(i.blocked === 'passer' || i.blocked === 'occupied')"]
  ]) {
    assert.equal(m[key].split(from).length,2)
    m[key]=m[key].replace(from,to)
  }
  return m
}
module.exports={apply}

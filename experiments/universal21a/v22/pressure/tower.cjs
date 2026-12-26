'use strict'
// Isolate the tower budget. Keep original storage and vehicle routing.
function apply(base) {
  const m=require('./patch.cjs').apply(base)
  m.sustain=base.sustain
  m.u18adaptive=base.u18adaptive
  return m
}
module.exports={apply}

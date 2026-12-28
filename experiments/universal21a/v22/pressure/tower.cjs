'use strict'
// Isolate the tower budget. Keep original storage and vehicle routing.
function apply(base) {
  return require('./patch.cjs').apply(base,true)
}
module.exports={apply}

'use strict'
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
function apply(modules) {
  assert(!modules.seatBudget,'seat budget already applied')
  const m={...modules,seatBudget:fs.readFileSync(path.join(__dirname,'policy.js'),'utf8').replaceAll('\r\n','\n')}
  function patch(k,source,output){
    assert.equal(m[k].split(source).length,2,'missing or ambiguous '+k+' hook')
    m[k]=m[k].replace(source,()=>output)
  }
  for(const prefix of ['','he_']){
    const src="require('desk').workforce(policy.metrics,economy.current()?.rate)"
    patch(prefix+'u16scale',src,"require('seatBudget').limit("+src+",economy.current())")
    patch(prefix+'economy','  status.rate = state.rate',
      "  status.rate = state.rate\n  require('seatBudget').sample(sp,workers,status)")
  }
  return m
}
module.exports={apply}

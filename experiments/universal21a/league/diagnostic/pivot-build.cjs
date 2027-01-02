'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
function apply(original){
  const m={...original,pivot:fs.readFileSync(require.resolve('./pivot-policy.js'),'utf8').replaceAll('\r\n','\n')}
  for(const key of ['u18remote','he_u18remote']){
    const a="require('anchor').confirm(Memory.control,a)"
    const b="const offer=choose(bids.filter(b=>require('siege').keep(b,rooms,now)),credits+Math.max(retry?cap:0,1000-(state.projectCost||0)))"
    assert.equal(m[key].split(a).length,2)
    assert.equal(m[key].split(b).length,2)
    const args=b.slice('const offer=choose('.length,-1)
    m[key]=m[key].replace(a,a+"\n require('pivot').confirm(state,a)")
      .replace(b,"const offer=require('pivot').select(choose,"+args+",state,now,sp.room.energyAvailable)")
    new Function('module','require',m[key])
  }
  return m
}
module.exports={apply}

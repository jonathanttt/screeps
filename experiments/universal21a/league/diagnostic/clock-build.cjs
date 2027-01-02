'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const yieldBuild=require('./yield-build.cjs')
const names=['Base','Dry','Sink','Window','DryWindow','Escrow','SinkEscrow','DryWindowEscrow']
function build(old,arm){
  assert(names.includes(arm))
  if(arm.endsWith('Escrow')){
    const m={...build(old,arm.slice(0,-6)||'Base')}
    m.escrow=fs.readFileSync(require.resolve('./escrow-policy.js'),'utf8').replaceAll('\r\n','\n')
    for(const k of ['','he_']){
      const infra=k+'infra',colony=k+'colony'
      const paid='(state.paid = Game.time)'
      const issue='const result = sp.spawnCreep(body, prefix + name, { memory })'
      assert.equal(m[infra].split(paid).length,2)
      assert.equal(m[colony].split(issue).length,2)
      m[infra]=m[infra].replace(paid,'(state.take={name:c.name,amount:n}) && '+paid)
      m[colony]=m[colony].replace(issue,issue+"\n  if(result===OK)require('escrow')(sp,body,Game.time,Memory.v13e.infra,Game.creeps,BODYPART_COST,OK)")
      new Function('module','require',m[infra])
      new Function('module','require',m[colony])
    }
    return m
  }
  if(!arm.endsWith('Window'))return yieldBuild.build(old,arm)
  const m={...yieldBuild.build(old,arm==='DryWindow'?'Dry':'Base')}
  m.turn=fs.readFileSync(require.resolve('./clock-policy.js'),'utf8').replaceAll('\r\n','\n')
  const mark=' const {body,room,role,line,charge,reason,gain}=next'
  assert.equal(m.he_u18remote.split(mark).length,2)
  m.he_u18remote=m.he_u18remote.replace(mark," if(require('turn').protect(sp,crew,next,P,j))return\n"+mark)
  new Function('module','require',m.he_u18remote)
  return m
}
module.exports={build,names}

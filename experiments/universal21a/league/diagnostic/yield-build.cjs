'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const arms=['Base','Lift','Sink','Pair','Repeat']
const extra=['Dry','Audit']
function build(old,arm){
  assert(arms.includes(arm)||extra.includes(arm))
  if(arm==='Audit')return old
  if(arm==='Base'||arm==='Repeat')return old
  const m={...old}
  if(arm==='Dry'){
    for(const k of ['u18adaptive','he_u18adaptive']){
      const a='p.resourceType === E && active.pos.isNearTo(p)'
      edit(k,a,a+' && (p.pos.isNearTo(f.pos) || !p.pos.inRangeTo(controller,4))')
    }
    return m
  }
  m.turnout=fs.readFileSync(require.resolve('./yield-policy.js'),'utf8').replaceAll('\r\n','\n')
  function edit(k,a,b){
    assert.equal(m[k].split(a).length,2,k+' '+a)
    m[k]=m[k].replace(a,()=>b)
    new Function('module','require',m[k])
  }
  const relief="require('relief').protect(sp,own,s.j,before)"
  edit('iCampaign',relief,relief+"\n require('turnout').protect(sp,own,s.j,before,"+(arm!=='Sink')+","+(arm!=='Lift')+")")
  edit('jControl','if(j.relief)return', 'if(j.yieldJob)return\n  if(j.relief)return')
  for(const prefix of ['','he_']){
    const adapt=prefix+'u18adaptive'
    const sample='fleet.observe(sp, P, flows, piles, trucks)'
    edit(adapt,sample,sample+"\n    require('turnout').observe(Memory.yieldState||={},flows,piles,stores,trucks,Game.time)")
    const paid='if (scaled.scaled) Memory.v13e.scaledSpawns'
    edit(adapt,paid,'if (scaled.memory.yieldJob) Memory.yieldState.paid=Game.time\n          '+paid)
    const mark='  const deficit=status.carry<status.goal'
    edit(prefix+'u16scale',mark,`  const bid=Memory.v21i.j.yieldJob
  if(bid&&!order?.tower){
    const {role,n,field}=bid
    const line=lines.find(l=>l.f.i===field)
    const car=role==='c',slot=car?free(line.truck):free(workers)
    if(car||slot<seatCount){
      const parts=car?body(0,n,n):body(n,cap>=n*100+150?2:1,cap>=n*100+200?2:1)
      const chosen=job(role,car?field:slot%fields.length,slot,parts)
      chosen.memory.yieldJob=true
      return chosen
    }
  }
`+mark)
  }
  return m
}
module.exports={arms,extra,build}

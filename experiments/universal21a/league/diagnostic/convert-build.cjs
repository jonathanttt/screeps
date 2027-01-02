'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(old,arm){
  if(arm==='Sweep'){
    const m={...old,sweep:fs.readFileSync(require.resolve('./sweep-policy.js'),'utf8').replaceAll('\r\n','\n')}
    for(const key of ['u18adaptive','he_u18adaptive']){
      const a='const drop = active.room',b='.sort((a,b)=>b.amount-a.amount)[0]'
      assert.equal(m[key].split(a).length,2)
      assert.equal(m[key].split(b).length,2)
      m[key]=m[key].replace(a,"const drop = require('sweep').choose(active.room").replace(b,', free)')
      new Function('module','require',m[key])
    }
    return m
  }
  if(arm==='Flow')return patch(patch(old,'Dock'),'Spend')
  assert(['Base','Repeat','Drain','Spend','Dock','Return'].includes(arm))
  if(arm==='Base'||arm==='Repeat')return old
  const m={...old,conversion:fs.readFileSync(require.resolve('./convert-policy.js'),'utf8').replaceAll('\r\n','\n')}
  if(arm==='Return'){
    delete m.conversion
    for(const key of ['landing','return'])m[key]=fs.readFileSync(require.resolve('./'+key+'-policy.js'),'utf8').replaceAll('\r\n','\n')
    for(const key of ['u18remote','he_u18remote']){
      const mark="const yieldExit=m.role==='rc'&&"
      edit(key,mark,"if(m.role==='rc'&&!recall&&!unsafeExit&&!intercepted&&require('return').land(c,sp,obstacle))continue\n  "+mark)
    }
    return m
  }
  if(arm==='Dock'){
    delete m.conversion
    m.dockFlow=fs.readFileSync(require.resolve('./dock-flow.js'),'utf8').replaceAll('\r\n','\n')
  }
  function edit(k,a,b){
    assert.equal(m[k].split(a).length,2,k)
    m[k]=m[k].replace(a,()=>b)
    new Function('module','require',m[k])
  }
  for(const prefix of ['','he_']){
    if(arm==='Dock'){
      const k=prefix+'u18adaptive'
      edit(k,'const assigned = bays.map(',"const dockPlan=require('dockFlow').map(workers,bays,seats,stores,controller)\n    const assigned = bays.map(")
      edit(k,'const dock = bays[m.dock]',"m.dock=dockPlan(tr,m.dock,tr===protectedTruck,cargo)\n      const dock = bays[m.dock]")
      continue
    }
    if(arm==='Spend'){
      const anchor='const target=techBid.target'
      edit(prefix+'u16scale',anchor,"require('conversion').demand(Memory.v13eStatus,Memory.v21i.j,techBid,work,room)\n  "+anchor)
      continue
    }
    const k=prefix+'u18adaptive',mark='fleet.observe(sp, P, flows, piles, trucks)'
    edit(k,mark,mark+"\n    require('conversion').scan(flows,piles,trucks)")
    const set='d.goal = economy.carry(sp, d.f, base, fleet.target(sp, P, d.f, base))'
    edit(k,set,set+"\n      d.goal = require('conversion').capacity(d.f,d.goal)")
    const target="require('kPlus').invest(f,room)"
    edit(prefix+'u16scale',target,"require('conversion').capacity(f,"+target+")")
  }
  return m
}
module.exports={patch}

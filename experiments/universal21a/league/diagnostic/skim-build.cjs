'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {patch}=require('./convert-build.cjs')
function build(old,arm){
  assert(['Survey','Skim','Plain','Bulk'].includes(arm))
  const m=patch(old,'Clear')
  if(arm==='Plain')return m
  m.skim=fs.readFileSync(require.resolve('./skim-policy.js'),'utf8').replaceAll('\r\n','\n')
  if(arm==='Bulk'){
    m.bulk=fs.readFileSync(require.resolve('./bulk-policy.js'),'utf8').replaceAll('\r\n','\n')
    for(const k of ['u16scale','he_u16scale']){
      const a='const pairs=Math.min(6,Math.floor(cap/100),Math.max(2,l.goal-l.carry))'
      assert.equal(m[k].split(a).length,2)
      m[k]=m[k].replace(a,`const nominal=Math.min(6,Math.floor(cap/100),Math.max(2,l.goal-l.carry))
    const pairs=require('bulk')(nominal,cap,l,work,Memory.v13e.fleet16?.lines[l.f.i],Game.time,policy,Memory.v21i.j,Memory.v13eStatus.wartime)
    if(pairs>nominal){
      const a=Memory.bulkBid||={offers:0}
      a.offers++;a.last=Game.time;a.normal=nominal;a.pairs=pairs
    }`)
      new Function('module','require',m[k])
    }
  }
  for(const k of ['u18adaptive','he_u18adaptive']){
    function edit(a,b){
      assert.equal(m[k].split(a).length,2)
      m[k]=m[k].replace(a,()=>b)
    }
    const key='fleet.observe(sp, P, flows, piles, trucks)'
    edit(key,`require('skim').settle(trucks)
    ${key}`)
    edit('      if (active && free) {','      let reserved\n      if (active && free) {')
    edit('        if (drop && active.pickup(drop)',`        reserved=drop
        if (drop && active.pickup(drop)`)
    const end='      for (const m of team) {\n        const post ='
    edit(end,`      require('skim')(local,active,piles,f,reserved,${arm==='Skim'})
${end}`)
    new Function('module','require',m[k])
  }
  return m
}
module.exports={build}

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {compile,hash}=require('./base.cjs'),{release}=require('./c7.cjs')
const {verify}=require('./c7-pack.cjs')
test('C7 retains defense and has a distinct deployment identity',()=>{
  const old=compile(),c=release()
  assert.equal(c.modules.main,old.modules.main.replace(old.manifest.version,c.version))
  for(const k of ['defense','wartime','planner','u18adaptive','infra'])assert.equal(c.modules[k],old.modules[k])
  assert.match(c.modules.u18remote,/!rooms\[explore\].path/)
  assert.match(c.modules.u18remote,/now-m.watchStart<180/)
})
test('package gate rejects stale results, losses on the neutral route and late detection',()=>{
  const c=release(),b=compile()
  const read=(key)=>{
    const old=key.startsWith(b.manifest.version+'-'),s=key.endsWith('-contact')
    const last={tick:1800,local:100,north:30,upgrades:5,spawn:20,pilot:old?0:20,
      south:old?0:35,west:35,afterSpawn:old?110:145}
    return {version:old?b.manifest.version:c.version,engine:'test',scenario:s?'contact':'cold',limit:1800,
      route:s?'E52N17':'E53N16',code:hash(JSON.stringify(old?b.modules:c.modules)),
      first:{second:5,repaid:100,stop:750},orders:[[10,'rm',null,20,!old]],frames:[last]}
  }
  assert.equal(verify(c,read).cold.last.south,35)
  for(const change of [r=>r.code='x',r=>r.first.stop=790,r=>r.frames[0].south=0,r=>r.orders=[]]){
    assert.throws(()=>verify(c,k=>{const r=read(k);change(r);return r}))
  }
})

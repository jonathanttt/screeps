'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {choose,build}=require('./champion.cjs')
const fixture=(group,versions,i,n)=>({group,clear:true,table:versions.map((version,k)=>({version,score:100-k,tail:20+k,wins:n,worst:0})),
  maps:Array.from({length:n},()=>({seed:i++}))})
test('report the final winner even when selection failed to repeat',()=>{
  const a=fixture('challenge',['C','E','B','Counter+'],0,8),b=fixture('defend',['E','Counter+','C','O'],8,4)
  const r=choose(a,b)
  assert.equal(r.version,'E')
  assert.equal(r.repeated,false)
  assert.equal(r.strongestIncome,false)
  assert.equal(choose(a,fixture('defend',['C','Counter+','E','O'],8,4)).repeated,true)
  assert.throws(()=>choose(a,fixture('defend',['C','B','E','O'],8,4)))
  assert.throws(()=>choose(a,fixture('defend',['C','Counter+','E','O'],7,4)))
})
test('local champion build carries only a single home and the frozen program',()=>{
  const job=require('./challenge.lock.json')[0]
  const m=build('E','E2S2',job)
  assert(m.lanes&&m.desk&&m.localSight&&!m.plan)
  for(const r of Object.values(m).join('\n').match(/[WE]\d+[NS]\d+/g)||[])assert.equal(r,'E2S2')
})

'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(base){
  assert(!base.shift)
  const m={...base,shift:fs.readFileSync(require.resolve('./shift-policy.js'),'utf8').replaceAll('\r\n','\n')}
  function edit(key,from,to){
    assert.equal(m[key].split(from).length,2,key)
    m[key]=m[key].replace(from,()=>to)
    new Function('module','require',m[key])
  }
  const a=" require('marshal').begin()"
  edit('iCampaign',a," require('shift').plan(sp,own,s.j,before)\n"+a)
  for(const pre of ['','he_']){
    const marker="if(j.coverBid||!ready||recall||sp.spawning||v.lastSpawn===now"
    edit(pre+'u18remote',marker,"if(j.shift||j.coverBid||!ready||recall||sp.spawning||v.lastSpawn===now")
    const h='  if(critical)return critical'
    edit(pre+'u16scale',h,h+"\n  const handoff=require('shift').order(seatCount,fields)\n  if(handoff)return handoff")
  }
  return m
}
module.exports={patch}

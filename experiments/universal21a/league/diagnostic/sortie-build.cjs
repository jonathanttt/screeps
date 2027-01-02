'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
function apply(original,policy){
  const m={...original}
  function edit(k,a,b){
    assert.equal(m[k].split(a).length,2,k)
    m[k]=m[k].replace(a,()=>b)
  }
  const end='for(const c of units)act(c,book,a)'
  if(policy==='Stand'){
    // Keep recon, existing attackers, regular escorts, and the other campaign.
    edit('press',end,end+'\n  return')
  }else{
    assert(['OneOrder','Contest'].includes(policy))
    contest(m,edit,end,policy)
  }
  for(const k of ['press','iCampaign'])new Function('module','require',m[k])
  return m
}
function contest(m,edit,end,policy){
  // Split movement from the purchasing decision. Defense and existing
  // assignments run first, before placing another discretionary order.
  edit('press',end,end+"\n}\nfunction fund(sp,own,s,before){\n  const now=Game.time,a=Memory.press,book=a.book\n  if(Memory.v13e.lastSpawn===now||s.j.hold||s.j.coverBid)return\n  const units=own.filter(c=>c.memory.press)")
  edit('press','module.exports={run,signal,pick}','module.exports={run,signal,pick,fund}')
  const front="require('block')(sp,homes,places,s,own)"
  edit('iCampaign',front,front+"\n require('press').fund(sp,own,s,before)")
  if(policy==='OneOrder')return
  m.contest=fs.readFileSync(require.resolve('./contest-policy.js'),'utf8').replaceAll('\r\n','\n')
  edit('press','a.guards=guards;a.protected=false',"a.guards=guards;a.protected=false\n    require('contest').sight(a,point,now)")
  edit('press','const target=pick(book,now,new Set(units.map(c=>c.memory.target)),n=>Game.map.getRoomLinearDistance(sp.room.name,n))',
    "const target=require('contest').pick(sp,own,book,now)")
  edit('press','  b.attempts++','  b.hitsOnBuy=b.hits\n  b.attempts++')
}
module.exports={apply}

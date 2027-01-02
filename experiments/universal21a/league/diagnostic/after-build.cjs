'use strict'
// Local four-player continuation only. Existing units and private Memory are
// retained. Everyone can revisit known rooms with their own scouts. Only the
// candidate's authority to commission home raids changes between treatments.
const assert=require('node:assert/strict'),fs=require('node:fs')
const read=x=>fs.readFileSync(require.resolve('./'+x+'-policy.js'),'utf8').replaceAll('\r\n','\n')
function replace(source,mark,value){
  assert.equal(source.split(mark).length,2,mark)
  return source.replace(mark,()=>value)
}
function apply(old,attack){
  assert(!old.reconIntel&&!old.homeRaid)
  const m={...old,reconIntel:read('recon')}
  m.block=replace(m.block,'if(book[r]?.closed&&c.room.name!==r){',
    'if(book[r]?.closed&&c.room.name!==r&&!(peek?.unit===c.name&&peek.dest===name&&r===name)){')
  m.block=replace(m.block,' for(const c of scouts){',` const peek=require('reconIntel').plan(scouts,book,now,true)
 for(const c of scouts){
   if(peek?.unit===c.name){travel(c,peek.dest);continue}`)
  if(attack){
    m.homeRaid=read('press').replaceAll('Memory.press','Memory.homeRaid')
      .replaceAll('memory.press','memory.homeRaid').replaceAll('press:true','homeRaid:true')
    // This is additional capacity only. Do not overwrite a prior spawn intent.
    m.homeRaid=replace(m.homeRaid,'if(units.length>=3','if(Memory.v13e?.lastSpawn===now||units.length>=3')
    const block="require('block')(sp,homes,places,s,own)"
    m.iCampaign=replace(m.iCampaign,block,block+"\n require('homeRaid').run(sp,own,s,before)")
  }
  for(const k of ['reconIntel','block','homeRaid','iCampaign'])if(m[k])new Function('module','require',m[k])
  return m
}
function lineup(modules,seat,arm){
  assert(['Hold','Breach','Hold2','Breach2'].includes(arm))
  return modules.map((m,i)=>apply(m,i!==seat||arm.startsWith('Breach')))
}
module.exports={apply,lineup}

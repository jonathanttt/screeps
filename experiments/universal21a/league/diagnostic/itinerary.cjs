'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(old){
  const m={...old,itinerary:fs.readFileSync(require.resolve('./itinerary-policy.js'),'utf8').replaceAll('\r\n','\n')}
  for(const key of ['u18remote','he_u18remote']){
    function once(a,b){
      assert.equal(m[key].split(a).length,2,a)
      m[key]=m[key].replace(a,()=>b)
    }
    once('return Object.keys(paths).filter(n=>n!==home)','return {paths,names:Object.keys(paths).filter(n=>n!==home)}')
    once('const names=scout(sp,state,now)','const {paths,names}=scout(sp,state,now)')
    once('const path = Memory.v13e?.outposts?.rooms?.[c.memory.target]?.path',
      "const path = c.memory.role==='scout'&&c.memory.march ? undefined : Memory.v13e?.outposts?.rooms?.[c.memory.target]?.path")
    once("   if(recall||!explore||c.room.name!==home)homeward(c,sp)\n   else {m.target=explore;cross(c,explore)}",
      `   const leg=require('itinerary').step(m,c.room.name,home,paths,rooms,now,recall,explore)
   if(!leg)homeward(c,sp)
   else if(isEdge(c.pos)){
     // A return journey may begin on the very border it must cross.
     // Walk off the arrival tile before using that exit a second time.
     walk(c,new RoomPosition(25,25,c.room.name),20)
   }else if(cross(c,leg)===false)m.march.back=true`)
    new Function('module','require',m[key])
  }
  return m
}
function lock(){
  const entries=[3,4].map(i=>require('./pursuit.cjs').build(i,'Itinerary').job)
  for(const j of entries)require('./greed-report.cjs').paired(require('./pursuit-Dry-lock.json').find(a=>a.index===j.index),j)
  assert.equal(new Set(entries.map(j=>j.normalized[3])).size,1)
  require('./pool.cjs').saveOnce('pursuit-Itinerary-lock.json',entries)
  return entries
}
function jobs(){
  return lock().map(j=>({key:j.id,script:'pursuit.cjs',args:['run',j.index,j.variant],done:require('./pursuit.cjs').file(j.id)}))
}
module.exports={patch,lock,jobs}
if(require.main===module)console.log(lock().map(j=>[j.index,j.home,j.hashes[j.seat].slice(0,10)]))

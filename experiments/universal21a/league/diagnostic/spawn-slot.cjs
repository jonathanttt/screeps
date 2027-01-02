'use strict'
// Candidates in this league own one spawn. Keep both teams' actions;
// arbitrate only new bodies. A failed request never consumes the slot.
const assert=require('node:assert/strict')
function patch(old,mode){
 if(mode==='Original')return old
 if(['Dispatch','Credit','Joint','Window'].includes(mode))return require('./dispatch.cjs').patch(patch(old,'Shift'),mode)
 if(['Cadence','CadenceRepeat'].includes(mode))return require('./cadence.cjs').patch(patch(old,'Shift'))
 if(['Pier','PierRepeat'].includes(mode))return require('./pier.cjs').patch(patch(old,'Shift'))
 if(['Shift','ShiftRepeat'].includes(mode))return require('./shift.cjs').patch(patch(old,'Last'))
 if(['Last','LastRepeat'].includes(mode))return require('./end-leg.cjs').patch(patch(old,'Hunt'),true)
 if(mode==='Finish')return require('./end-leg.cjs').patch(patch(old,'Hunt'))
 if(mode==='Marshal'||mode==='Hunt')return require('./marshal.cjs').patch(old,mode)
 assert(['Cover','Raid'].includes(mode))
 const m={...old}
 if(mode==='Cover'){
   const a=" require('press').run(sp,own,s,before)",b=" require('block')(sp,homes,places,s,own)"
   assert.equal(m.iCampaign.split(a+'\n'+b).length,2)
   m.iCampaign=m.iCampaign.replace(a+'\n'+b,b+'\n'+a)
 }
 const key=mode==='Cover'?'press':'block',marker='if(sp.spawnCreep(body,name,{memory})!==OK)return'
 assert.equal(m[key].split(marker).length,2)
 m[key]=m[key].replace(marker,"if(Memory.v13e?.lastSpawn===now)return\n "+marker)
 new Function('module','require',m.iCampaign)
 new Function('module','require',m[key])
 return m
}
module.exports={patch}

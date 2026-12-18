'use strict'
const assert=require('node:assert/strict')
const config=smoke=>smoke?{start:51,end:100}:{start:35001,end:45000}
// A laboratory supply shock. Do not edit terrain, ownership, traffic,
// existing cargo, creeps, reservations or pre-existing ground piles.
async function setOutage(db,rooms,plans,bots,until,closed){
  const affected=[]
  for(const j of new Set(plans.map(p=>p.target))){
    assert(j!==0&&j!==8)
    const room=rooms[j]
    const minerals=await db['rooms.objects'].find({room,type:'source'})
    assert.equal(minerals.length,2)
    for(const s of minerals){
      affected.push([j,s.x,s.y,s.energy,s.energyCapacity])
      await db['rooms.objects'].update({_id:s._id},{$set:closed?
        {energy:0,nextRegenerationTime:until+20}:
        {energy:s.energyCapacity,nextRegenerationTime:null}})
    }
  }
  for(const [i,bot] of bots.entries()){
    const user=bot.id,room=rooms[plans[i].target]
    if(closed)await db['rooms.flags'].insert({user,room,data:'OffsiteAlert~1~1~25~25'})
    else await db['rooms.flags'].removeWhere({user,room})
    const state=await db['rooms.flags'].find({user,room})
    assert.equal(state.length,closed?1:0)
  }
  return affected
}
module.exports={config,setOutage}

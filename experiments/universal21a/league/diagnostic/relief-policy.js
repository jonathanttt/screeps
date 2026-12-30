'use strict'
// Use a separate below-650 recovery reservation. The existing high-capacity
// floor can quote a 600-cost truck and is intentionally left unchanged.
function choose(state,room,home,now,unsafe){
  const end=()=>{
    if(state.on){state.on=false;state.end=now}
  }
  if(room.controller.level<3||room.energyCapacityAvailable>=650||unsafe)return end()
  const live=home.filter(c=>c.spawning||c.ticksToLive>50)
  const miners=live.filter(c=>c.memory.role==='m')
  const trucks=live.filter(c=>c.memory.role==='c')
  const tech=live.some(c=>['u','w'].includes(c.memory.role))
  if(!state.on){
    if(trucks.length>2||tech&&trucks.length>=2&&miners.length)return
    state.on=true;state.start=now
    state.first??=now
    state.entries=(state.entries||0)+1
  }
  if(trucks.length>=3&&miners.length&&tech)return end()
  state.ticks=(state.ticks||0)+1
  state.counts=[miners.length,trucks.length,Number(tech)]
  // When mining and hauling are both missing, let the existing recovery
  // code handle bootstrap but keep the optional campaign off the Spawn.
  if(!miners.length||!trucks.length)return 'bootstrap'
  if(trucks.length<2)return 'c'
  return !tech?'u':'c'
}
function protect(sp,own,j,before){
  const room=sp.room
  if(!before?.ok||j.floor||room.energyCapacityAvailable>=650||room.controller.level<3){
    if(Memory.relief?.on)Object.assign(Memory.relief,{on:false,end:Game.time})
    return
  }
  const home=own.filter(c=>c.room.name===room.name&&c.memory.v13e&&!c.memory.remote)
  const unsafe=before.wartime?.blockRemote||before.wartime?.pause||before.wartime?.restart||
    room.find(FIND_HOSTILE_CREEPS).some(c=>c.getActiveBodyparts(ATTACK)||c.getActiveBodyparts(RANGED_ATTACK))
  const mode=choose(Memory.relief||={},room,home,Game.time,unsafe)
  if(!mode)return
  Object.assign(j,{floor:true,reason:'relief',relief:mode,reserve:mode==='u'?300:200,hold:false})
}
function request(crew,j){
  if(j.relief==='bootstrap')return
  const role=j.relief,car=role==='c'
  const miners=crew.filter(c=>c.memory.role==='m')
  const cars=crew.filter(c=>c.memory.role==='c')
  if(!miners.length||!cars.length)return
  const candidates=[...new Set(miners.map(c=>c.memory.field).filter(Number.isInteger))]
  if(!candidates.length)return
  const assigned=f=>cars.filter(c=>c.memory.field===f&&(c.spawning||c.ticksToLive>50))
    .reduce((n,c)=>n+c.getActiveBodyparts(CARRY),0)
  const field=candidates.sort((a,b)=>assigned(a)-assigned(b)||a-b)[0]
  let slot=0
  while(crew.some(c=>(car?c.memory.role==='c'&&c.memory.field===field:
     ['u','w'].includes(c.memory.role))&&c.memory.slot===slot))slot++
  const key=role+field+'-'+slot
  const body=car?[CARRY,CARRY,MOVE,MOVE]:[WORK,WORK,CARRY,MOVE]
  return {name:key+'-'+Game.time,body,scaled:true,memory:{role,field,slot,key,relief:true}}
}
module.exports={choose,protect,request}

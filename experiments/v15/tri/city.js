'use strict'
// Non-combat port of the legacy tri/empire campaign. The primary mining route
// retains V15's own two-source dispatcher, even while the new city is founded.
const P=require('cityPlan'),go=require('cityTransit').go,E=RESOURCE_ENERGY
const worker=[WORK,CARRY,CARRY,MOVE,MOVE]
const route=j=>2*j+Number(P.costs[2*j]>P.costs[2*j+1])
const point=j=>new RoomPosition(...P.controllers[j],P.rooms[j])
const order=(role,j,body,slot=0)=>({body,name:role+'-'+j+'-'+Game.time,
  memory:{role,infra:true,mission:true,j,slot}})
const ready=c=>c.spawning||c.ticksToLive>110
const armed=c=>c.getActiveBodyparts(ATTACK)>0||c.getActiveBodyparts(RANGED_ATTACK)>0

// The two competing V15 versions share the exact same response to a sighting.
exports.alarm=function(){
  const room=Game.rooms[P.rooms[P.primary]]
  if(room&&room.find(FIND_HOSTILE_CREEPS).some(armed))Memory.threatUntil=Game.time+200
  return Game.time<(Memory.threatUntil||0)
}
function observe(me){
  const known=Memory.survey||(Memory.survey={})
  for(let j=1;j<P.rooms.length;j++){
    const room=Game.rooms[P.rooms[j]],ctrl=room&&room.controller
    if(!ctrl)continue
    const others=room.find(FIND_HOSTILE_CREEPS)
    const owner=ctrl.owner?.username||null,reservation=ctrl.reservation?.username||null
    known[j]={seen:Game.time,owner,reservation,traffic:others.length,
      blocked:!!owner||!!(reservation&&reservation!==me),
      until:others.some(armed)?Game.time+300:known[j]?.until||0}
  }
  return known
}
function choose(known,goal){
  const next=[]
  for(let j=1;j<P.rooms.length;j++){
    if(j===P.primary)continue
    const f=route(j),gates=P.fieldGates[f],v=known[j]
    if(v&&v.blocked&&Game.time-v.seen<600)continue
    // Check all observed legs, not just the destination. A scout must still
    // visit the candidate before anyone can request a CLAIM body.
    if(gates.some(g=>known[P.rooms.indexOf(g[3])]?.until>Game.time))continue
    if(j===goal)return j
    const pressure=v&&Game.time-v.seen<600?v.traffic:0
    next.push({j,score:60*gates.length+P.costs[f]+12*pressure})
  }
  return next.sort((a,b)=>a.score-b.score)[0]?.j||null
}
function visit(c,j,range){
  if(c.room.name!==P.rooms[j]||!c.pos.inRangeTo(point(j),range)){
    go(c,point(j),range,route(j))
    return false
  }
  return true
}
function retarget(c,goal,sp){
  if(c.memory.j===goal&&goal)return true
  if(c.room.name!==sp.room.name){
    go(c,sp.pos,3,route(c.memory.j))
    return false
  }
  if(!goal)return false
  c.memory.j=goal
  delete c.memory._move
  return true
}

// Use the empire site's cost function. Construction uses the game's real
// site, settler labour, local harvests and spawn store, with no granted energy.
function buildSite(room,j,src){
  const cells=P.terrain[j],opts=[]
  const dist=(a,x,y)=>Math.max(Math.abs(a.pos.x-x),Math.abs(a.pos.y-y))
  for(let y=3;y<47;y++)for(let x=3;x<47;x++){
    if(cells[y*50+x]!=='0')continue
    const a=dist(src[0],x,y),b=dist(src[1],x,y),d=dist(room.controller,x,y)
    if(Math.min(a,b,d)<3)continue
    let walls=0
    for(let s=-1;s<=1;s++)for(let t=-1;t<=1;t++)walls+=+(cells[(y+s)*50+x+t]==='1')
    if(walls<3)opts.push({x,y,v:Math.max(a,b)*2+a+b+d+walls*6})
  }
  for(const p of opts.sort((a,b)=>a.v-b.v).slice(0,24))
    if(room.createConstructionSite(p.x,p.y,STRUCTURE_SPAWN,'City'+j)===OK)break
}
function develop(j,units){
  const room=Game.rooms[P.rooms[j]],ctrl=room.controller
  const spawn=room.find(FIND_MY_SPAWNS)[0]
  const site=room.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_SPAWN)
  const sources=room.find(FIND_SOURCES)
  if(!spawn&&!site)buildSite(room,j,sources)
  const crew=units.filter(c=>c.memory.j===j&&c.memory.role==='settler')
  const free=Array.from({length:spawn?16:10},(_,i)=>i).find(i=>!crew.some(c=>c.memory.slot===i&&ready(c)))
  if(spawn&&free!=null&&!spawn.spawning&&room.energyAvailable>=300){
    const req=order('settler',j,worker,free)
    spawn.spawnCreep(req.body,req.name,{memory:req.memory})
  }
  for(const c of crew){
    if(c.spawning)continue
    if(c.room.name!==room.name){go(c,ctrl.pos,3,route(j));continue}
    const m=c.memory
    if(!c.store[E])m.full=false
    if(!c.store.getFreeCapacity(E)||(c.store[E]&&c.ticksToLive<60))m.full=true
    if(!m.full){
      let src=sources[m.slot%2]
      if(!src.energy)src=sources.find(o=>o.energy)||src
      if(c.pos.isNearTo(src))c.harvest(src)
      else go(c,src.pos,1)
    }else if(spawn&&spawn.store.getFreeCapacity(E)>0&&m.slot%3!==2){
      if(c.pos.isNearTo(spawn))c.transfer(spawn,E)
      else go(c,spawn.pos,1)
    }else if(site&&ctrl.level>=2&&ctrl.ticksToDowngrade>1500){
      if(c.pos.inRangeTo(site,3))c.build(site)
      else go(c,site.pos,3)
    }else if(c.pos.inRangeTo(ctrl,3))c.upgradeController(ctrl)
    else go(c,ctrl.pos,3)
  }
  if(free!=null&&(!spawn||crew.length<3&&room.energyAvailable<300&&!spawn.spawning))
    return order('settler',j,worker,free)
}

exports.run=function(sp,crew){
  if(!P.expand||Game.gcl.level<2)return
  const state=Memory.campaign||(Memory.campaign={})
  const units=Object.values(Game.creeps).filter(c=>c.memory.mission)
  const known=observe(sp.owner.username)
  const owned=Object.keys(known).map(Number).find(j=>Game.rooms[P.rooms[j]]?.controller.my)
  state.city=owned||null
  const enough=crew.length>=13&&sp.room.controller.level>=2
  if(owned){
    state.goal=null
    const support=develop(owned,units)
    if(enough&&known[owned].until<=Game.time)return support
    return
  }
  const roomCount=Object.values(Game.rooms).filter(room=>room.controller?.my).length
  const goal=state.goal=Game.gcl.level>roomCount?choose(known,state.goal):null
  const v=known[goal]
  const clear=v&&!v.blocked&&v.until<=Game.time&&Game.time-v.seen<150
  for(const c of units){
    if(c.spawning||!retarget(c,goal,sp))continue
    if(c.memory.role==='surveyor')visit(c,goal,4)
    if(c.memory.role==='envoy'&&clear&&visit(c,goal,1)){
      const ctrl=c.room.controller
      if(!ctrl.owner&&(!ctrl.reservation||ctrl.reservation.username===sp.owner.username))
        c.claimController(ctrl)
    }
  }
  if(!goal||!enough)return
  if(clear&&sp.room.energyCapacityAvailable>=650&&!units.some(c=>c.memory.role==='envoy'&&ready(c)))
    return order('envoy',goal,[CLAIM,MOVE])
  if(!units.some(c=>c.memory.role==='surveyor'&&ready(c)))
    return order('surveyor',goal,[MOVE])
}

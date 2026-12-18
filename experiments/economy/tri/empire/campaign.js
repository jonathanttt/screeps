'use strict'
const P=require('plan'),go=require('transit').go,E=RESOURCE_ENERGY
const west=P.policy==='conquer',worker=[WORK,CARRY,CARRY,MOVE,MOVE]
const point=j=>new RoomPosition(...P.controllers[j],P.rooms[j])
const dist=(a,b)=>a.pos.getRangeTo(b)
const route=j=>2*j+(P.costs[2*j]>P.costs[2*j+1]?1:0)
const order=(role,j,body,slot=0)=>({body,name:role+'-'+j+'-'+Game.time,
 memory:{role,infra:true,mission:true,j,slot}})
const ready=c=>c.spawning||c.ticksToLive>110
function travel(c,j,r){
 if(c.room.name!==P.rooms[j]||!c.pos.inRangeTo(point(j),r)){
   go(c,point(j),r,route(j));return true
 }
 return false
}
function patrol(c,j){
 if(c.room.name!==P.rooms[j])return go(c,point(j),2,route(j))
 const room=c.room
 if(room.controller.owner&&!room.controller.my)return
 const targets=room.find(FIND_HOSTILE_CREEPS).filter(x=>!x.spawning&&!x.getActiveBodyparts(ATTACK))
 const cost=x=>dist(c,x)-(x.getActiveBodyparts(CLAIM)?22:x.getActiveBodyparts(WORK)?10:x.store[E]?7:0)
 const enemy=targets.sort((a,b)=>cost(a)-cost(b))[0]
 if(enemy){
   if(c.pos.isNearTo(enemy))c.attack(enemy)
   go(c,enemy.pos,1)
 }else go(c,new RoomPosition(...P.coords[j][c.memory.slot%2],P.rooms[j]),3)
}
function frontier(c,j,expand){
 if(travel(c,j,1))return
 const ctrl=c.room.controller
 if(ctrl.owner)return
 if(ctrl.reservation&&ctrl.reservation.username!==c.owner.username){
   if(west)c.attackController(ctrl)
 }else if(expand===j)c.claimController(ctrl)
 else c.reserveController(ctrl)
}
function buildSite(room,j){
 const src=room.find(FIND_SOURCES),ctrl=room.controller,opts=[]
 const cells=P.terrain[j],dist=(a,x,y)=>Math.max(Math.abs(a.pos.x-x),Math.abs(a.pos.y-y))
 for(let y=3;y<47;y++)for(let x=3;x<47;x++){
   if(cells[y*50+x]!=='0')continue
   const a=dist(src[0],x,y),b=dist(src[1],x,y),d=dist(ctrl,x,y)
   if(Math.min(a,b,d)<3)continue
   let walls=0
   for(let s=-1;s<=1;s++)for(let t=-1;t<=1;t++)walls+=+(cells[(y+s)*50+x+t]==='1')
   if(walls<3)opts.push({x,y,v:Math.max(a,b)*2+a+b+d+walls*6})
 }
 for(const p of opts.sort((a,b)=>a.v-b.v).slice(0,24)){
   if(room.createConstructionSite(p.x,p.y,STRUCTURE_SPAWN,'City'+j)===OK)break
 }
}
function city(j,units){
 const room=Game.rooms[P.rooms[j]],ctrl=room.controller
 const spawn=room.find(FIND_MY_SPAWNS)[0]
 const site=room.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_SPAWN)
 if(!spawn&&!site)buildSite(room,j)
 const sources=room.find(FIND_SOURCES),crew=units.filter(c=>c.memory.j===j&&c.memory.role==='settler')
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
exports.run=function(sp,crew,extensions){
 const me=sp.owner.username,t=Game.time,state=Memory.campaign||(Memory.campaign={})
 const units=Object.values(Game.creeps).filter(c=>c.memory.mission)
 const known=Memory.survey,rooms=Object.keys(known).map(Number)
 const mine=rooms.filter(j=>Game.rooms[P.rooms[j]]?.controller?.my)
 const candidates=rooms.filter(j=>t-known[j].seen<1600&&!known[j].owner)
 const open=candidates.filter(j=>!known[j].blocked)
 const score=j=>P.costs[route(j)]-(known[j].reservation===me?40:0)
   -(west&&P.order[j]===4?95:0)+(P.policy==='avoid'?12:1)*known[j].traffic
 const pick=xs=>xs.sort((a,b)=>score(a)-score(b))[0]
 const canExpand=Game.gcl.level>1+mine.length
 if(!canExpand)state.goal=null
 else if(!open.includes(state.goal))state.goal=pick(open)||null
 const expand=state.goal
 let support
 for(const j of mine){const next=city(j,units);if(!support)support=next}
 // Only observed traffic and reservations influence the raiding party.
 if(west&&(!state.raid||t>=state.review||known[state.raid]?.owner)){
   const priority=j=>known[j].traffic*6+(known[j].blocked?24:0)-P.costs[route(j)]/5+(P.order[j]===4?6:0)
   state.raid=candidates.filter(j=>known[j].traffic||known[j].blocked).sort((a,b)=>priority(b)-priority(a))[0]||null
   state.review=t+350
 }
 for(const c of units)if(!c.spawning){
   const {role,j}=c.memory
   if(role==='guard')patrol(c,j)
   if(role==='envoy')frontier(c,j,expand)
 }
 if(crew.length<13)return
 const count=(role,j)=>units.filter(c=>c.memory.role===role&&(j==null||c.memory.j===j)&&ready(c)).length
 const claim=j=>order('envoy',j,[CLAIM,MOVE])
 if(expand&&extensions>=7&&!count('envoy',expand))return claim(expand)
 if(support)return support
 if(!west||sp.room.controller.level<2||crew.length<22)return
 const defense=mine.find(j=>known[j].traffic>0)
 const raid=defense||state.raid
 const capacity=sp.room.controller.level>=4?3:2
 if(raid&&count('guard')<capacity&&count('guard',raid)<2){
   return order('guard',raid,[ATTACK,ATTACK,MOVE,MOVE],count('guard',raid))
 }
 if(extensions>=7&&crew.length>=38){
   const attack=candidates.filter(j=>known[j].reservation&&known[j].blocked&&
      (P.order[j]===4||j===raid)).sort((a,b)=>score(a)-score(b))[0]
   if(attack&&count('envoy')<2&&count('envoy',attack)<2)return claim(attack)
 }
}

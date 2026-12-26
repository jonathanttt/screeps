'use strict'
// This module is loaded only inside the local three-room experiment.
const {ours,queue,guarded}=require('config')
const west='E52N17',home=ours?'E53N17':'E51N17'
const point=(x,y)=>new RoomPosition(x,y,west)
const near=()=>point(37,9),far=()=>point(8,34),controller=()=>point(8,16)
const move=(c,p,range=1)=>c.moveTo(p,{range,reusePath:9,maxRooms:5,plainCost:2,swampCost:10})
function take(c){
 const b=Game.rooms[home].storage
 if(c.store.energy && (c.memory.full||!c.store.getFreeCapacity()||c.ticksToLive<95)){
  c.memory.full=true
  if(c.transfer(b,RESOURCE_ENERGY)===ERR_NOT_IN_RANGE)move(c,b.pos)
  return
 }
 c.memory.full=false
 const targets=ours?[near(),far()]:[far(),near()]
 if(c.room.name!==west){move(c,targets[0]);return}
 const boxes=targets.map(p=>p.lookFor(LOOK_STRUCTURES).find(s=>s.structureType===STRUCTURE_CONTAINER))
 const choice=boxes.find(s=>s&&s.store.energy>=Math.min(150,c.store.getFreeCapacity()))||boxes.find(s=>s&&s.store.energy)
 if(ours&&boxes[0]&&(!boxes[0].store.energy||boxes[0].store.energy<150)&&c.room.controller.reservation?.username===c.owner.username&&Game.creeps&&Object.values(Game.creeps).some(m=>m.name.startsWith('mine')&&m.pos.isEqualTo(near()))){
  if(c.store.energy)c.memory.full=true
  else move(c,near(),2)
  return
 }
 if(!choice){
  if(c.store.energy)c.memory.full=true
  else move(c,targets[0],2)
  return
 }
 if(c.withdraw(choice,RESOURCE_ENERGY)===ERR_NOT_IN_RANGE)move(c,choice.pos)
}
function soldier(c,role){
 const escort=role==='escort',patrol=role==='guard',raid=role==='raid'
 const anchor=escort||patrol?near():raid?far():controller()
 if(c.room.name!==west){move(c,anchor,2);return}
 const hostiles=c.room.find(FIND_HOSTILE_CREEPS)
 const score=e=>{
  const range=c.pos.getRangeTo(e)
  const armed=e.getActiveBodyparts(ATTACK)||e.getActiveBodyparts(RANGED_ATTACK)
  const claim=e.body.some(p=>p.type===CLAIM)
  const truck=e.getActiveBodyparts(CARRY)&&!e.getActiveBodyparts(WORK)
  if(escort||patrol){
   if(escort&&!armed)return -1
   if(anchor.getRangeTo(e)>10&&range>3)return -1
   return (armed?120:80)-range
  }
  if(armed&&range<=3)return 200-range
  if(raid)return truck?100-range:-1
  return claim?100-range:-1
 }
 const enemy=hostiles.filter(e=>score(e)>0).sort((a,b)=>score(b)-score(a))[0]
 if(!enemy){if(!c.pos.inRangeTo(anchor,2))move(c,anchor,2);return}
 if(c.pos.inRangeTo(enemy,3))c.rangedAttack(enemy)
 if(!c.pos.inRangeTo(enemy,1))move(c,enemy.pos)
}
function act(c){
 const role=c.name.split('_')[0]
 if(role==='cart')return take(c)
 if(role==='claim'){
  if(!c.pos.inRangeTo(controller(),1))return move(c,controller())
  const ctrl=c.room.controller
  if(ctrl.reservation&&ctrl.reservation.username!==c.owner.username)c.attackController(ctrl)
  else c.reserveController(ctrl)
  return
 }
 if(role==='mine'){
  const p=ours?near():far()
  if(!c.pos.isEqualTo(p))return move(c,p,0)
  const s=c.pos.findClosestByRange(FIND_SOURCES)
  const box=p.lookFor(LOOK_STRUCTURES).find(o=>o.structureType===STRUCTURE_CONTAINER)
  if(c.store.energy&&box)c.transfer(box,RESOURCE_ENERGY)
  if(c.store.getFreeCapacity()&&s)c.harvest(s)
  return
 }
 soldier(c,role)
}
module.exports.loop=function(){
 const s=Object.values(Game.spawns)[0]
 const i=Memory.order||0,q=queue[i]
 if(q&&!s.spawning&&Game.time>=q.at&&s.spawnCreep(q.body,q.role+'_'+i)===OK)Memory.order=i+1
 for(const c of Object.values(Game.creeps))if(!c.spawning)act(c)
}

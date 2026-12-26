'use strict'
// Two equal-cost interventions for the paired trials. The patrol has a static
// list of neutral rooms to search and can act only on visible creeps.
function sweep(places,victim,bases){
 const sp=Object.values(Game.spawns)[0]
 const n=Game.time>=8200?2:Game.time>=4000?1:0
 if(!n||!sp)return
 const name='patrol'+n
 if(!sp.spawning&&Memory.patrolNumber!==n&&sp.room.energyAvailable>=130){
   if(sp.spawnCreep([MOVE,ATTACK],name,{memory:{role:'raider',next:n-1}})===OK){
     Memory.patrolNumber=n
     Memory.v13e.lastSpawn=Game.time
   }
 }
 const c=Game.creeps[name]
 if(!c||c.spawning)return
 const p=c.pos,room=c.room,m=c.memory
 if(places.includes(room.name)){
   const target=p.findClosestByRange(room.find(FIND_HOSTILE_CREEPS).filter(t=>t.owner.username===victim&&
    (t.getActiveBodyparts(WORK)||t.getActiveBodyparts(CARRY))))
   if(target){
     if(p.isNearTo(target))c.attack(target)
     else c.moveTo(target,{maxRooms:1,reusePath:1,range:1})
     return
   }
 }
 const dest=places[m.next%places.length]
 if(room.name===dest){
   if(!m.until)m.until=Game.time+65
   if(Game.time>m.until){m.until=0;m.next++;return}
   const src=p.findClosestByRange(room.find(FIND_SOURCES))
   if(src)c.moveTo(src,{range:2,maxRooms:1,reusePath:5})
 }else c.moveTo(new RoomPosition(25,25,dest),{range:20,reusePath:5,roomCallback:r=>bases.includes(r)&&r!==sp.room.name?false:undefined})
}
function install(m,places,victim,bases){
 const k="    const colony = require('colony')"
 require('node:assert/strict').equal(m.main.split(k).length,2)
 m.main=m.main.replace(k,()=>`    ;(${sweep.toString()})(${JSON.stringify(places)},${JSON.stringify(victim)},${JSON.stringify(bases)})\n${k}`)
}
module.exports={install}

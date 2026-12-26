'use strict'
const assert=require('node:assert/strict')
const hash=m=>require('node:crypto').createHash('sha256').update(JSON.stringify(m)).digest('hex')
// Both pressure arms use this identical V18.C modification. The attacker
// must be paid for, travel on the map, and see its target before chasing.
function raid(center,victim){
 const sp=Object.values(Game.spawns)[0],name='interceptor'
 if(!sp)return
 if(Game.time>=500&&!Memory.platoon&&!sp.spawning&&sp.room.energyAvailable>=130){
   if(sp.spawnCreep([MOVE,ATTACK],name,{memory:{role:'raider'}})===OK){
     Memory.platoon=Game.time
     Memory.v13e.lastSpawn=Game.time
   }
 }
 const unit=Game.creeps[name]
 if(!unit||unit.spawning)return
 if(unit.room.name!==center){
   unit.moveTo(new RoomPosition(25,25,center),{range:20,maxRooms:2,reusePath:6})
   return
 }
 const p=unit.pos
 if(!p.x||p.x===49||!p.y||p.y===49){
    unit.moveTo(new RoomPosition(25,25,center),{range:15,maxRooms:1,reusePath:3})
    return
 }
 if(!Memory.armAt)Memory.armAt=Game.time+80
 if(Game.time<Memory.armAt)return
 const targets=unit.room.find(FIND_HOSTILE_CREEPS).filter(c=>c.owner.username===victim &&
   (c.getActiveBodyparts(WORK)||c.getActiveBodyparts(CARRY)))
 const target=p.findClosestByRange(targets)
 if(!target)return
 if(p.isNearTo(target))unit.attack(target)
 else unit.moveTo(target,{range:1,maxRooms:1,reusePath:1})
}
function install(world,players,modules){
 const ix=players.findIndex(p=>p.version==='V18.C')
 const victim=['West','East','North'][players.findIndex(p=>p.version==='V21.A')]
 const m=modules[ix],k="    const colony = require('colony')"
 assert.equal(m.main.split(k).length,2)
 m.main=m.main.replace(k,()=>`    ;(${raid.toString()})(${JSON.stringify(world.rooms[4])},${JSON.stringify(victim)})\n${k}`)
 players[ix].hash=hash(m)
}
module.exports={install}

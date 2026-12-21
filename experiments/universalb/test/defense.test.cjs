'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
Object.assign(global, {
  RESOURCE_ENERGY:'energy', FIND_MY_STRUCTURES:'structures', FIND_HOSTILE_CREEPS:'enemies',
  FIND_MY_CREEPS:'creeps', STRUCTURE_CONTROLLER:'controller', STRUCTURE_TOWER:'tower',
  WORK:'work', ATTACK:'attack', RANGED_ATTACK:'ranged_attack', HEAL:'heal', CLAIM:'claim',
  OK:0, ERR_NO_PATH:-2,
})
const defense = require('../src/defense')
function setup(energy=250) {
  const shots = []
  const room = { name:'W3S1', find: k=>room[k], creeps:[], enemies:[], energyAvailable:700 }
  const at = (x,y) => ({ x,y,isNearTo:s=>Math.max(Math.abs(x-s.pos.x),Math.abs(y-s.pos.y))<=1 })
  const ctrl = room.controller = { my:true, level:5, pos:at(21,19), ticksToDowngrade:80000,
    safeModeAvailable:2, activateSafeMode(){ this.requested=true;return OK } }
  const spawn = { my:true, structureType:'spawn', room, id:'sp', hits:5000, pos:at(12,22) }
  const tower = (id,x) => ({ id, room, my:true, pos:at(x,12), hits:3000, structureType:'tower',
    isActive:()=>true, store:{ energy, getFreeCapacity:()=>1000-energy },
    attack:c=>{shots.push(c.id); return OK} })
  room.structures = [spawn,tower('a',15),tower('b',17)]
  global.Game = {time:10000, rooms:{W3S1:room}}
  global.Memory = {v13eDefense:{allies:['friend']}}
  function add(id,part,username='opponent',x=13,y=21) {
    const c={id,room,pos:at(x,y),owner:{username},hits:100,body:[{type:part,hits:100}]}
    room.enemies.push(c)
    return c
  }
  return {room,spawn,shots,ctrl,add,at}
}
test('friendly soldier, passing worker and MOVE scout do not draw fire or consume protection',()=>{
  const {room,shots,add,ctrl} = setup()
  add('a',ATTACK,'friend')
  add('b',WORK,'transit',34,35)
  add('c','move')
  defense.run(room)
  assert.deepEqual(shots,[])
  assert(!ctrl.requested)
})
test('both towers focus the attacker and follow only its support on the next tick',()=>{
  const {room,shots,add} = setup()
  add('soldier',ATTACK)
  add('medic',HEAL)
  add('other',HEAL,'stranger')
  const result = defense.run(room)
  assert.deepEqual(shots,['soldier','soldier'])
  room.enemies.shift()
  defense.run(room,result.status)
  assert.deepEqual(shots.slice(2),['medic','medic'])
})
test('other owned room in safe mode, cooldown and manual opt out prevent a second request',()=>{
  const {room,ctrl,add} = setup(0)
  add('enemy',ATTACK)
  Game.rooms.other={name:'other',controller:{my:true,safeMode:1}}
  defense.run(room)
  assert(!ctrl.requested)
  delete Game.rooms.other
  ctrl.safeModeCooldown=10
  defense.run(room)
  assert(!ctrl.requested)
  ctrl.safeModeCooldown=0
  Memory.v13eDefense.safeMode=false
  defense.run(room)
  assert(!ctrl.requested)
  Memory.v13eDefense.safeMode=true
  defense.run(room)
  assert(ctrl.requested)
})
test('peacetime tower supply preserves the spawn and protected delivery and limits the amount',()=>{
  const {room,spawn,at}=setup(230)
  const d=defense.run(room)
  let delivered=0
  const truck={room,pos:at(16,12),store:{energy:300},memory:{out:true},
    transfer:(t,e,n)=>{delivered+=n;return OK}}
  assert(!defense.assign(d,[truck],truck,0,spawn))
  assert(!defense.assign(d,[truck],null,150,spawn))
  assert.equal(delivered,0)
  assert.equal(defense.assign(d,[truck],null,0,spawn),truck)
  assert.equal(delivered,20)
})

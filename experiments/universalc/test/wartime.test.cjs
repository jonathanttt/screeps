'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const { run } = require('../src/wartime')
Object.assign(global,{
  WORK:'work',CARRY:'carry',MOVE:'move',ATTACK:'attack',RANGED_ATTACK:'ranged_attack',
  RESOURCE_ENERGY:'energy',BODYPART_COST:{work:100,carry:50,move:50},OK:0,
  FIND_STRUCTURES:10,FIND_SOURCES:11,FIND_CREEPS:12,FIND_HOSTILE_STRUCTURES:13,
  FIND_HOSTILE_CREEPS:14,OBSTACLE_OBJECT_TYPES:[],STRUCTURE_TOWER:'tower',
})
function setup() {
  const room = {controller:{my:true,pos:{x:25,y:25}},name:'W2N1',energyAvailable:300,find:()=>[]}
  const orders = [],sp = {room,owner:{username:'me'},spawnCreep(body,name,{memory}) {
    orders.push({body,name,memory})
    return OK
  }}
  global.Memory = {v13e:{}}
  global.Game = {time:100,rooms:{W2N1:room},map:{describeExits:()=>({})}}
  global.PathFinder = {
    CostMatrix:class {set(){}get(){return 0}clone(){return this}},
    search(){return {path:[{x:11,y:11}]}}
  }
  const defense={enabled:true,status:{threats:1,shots:[]},refill:[],attackers:[{pos:{x:6,y:6}}]}
  const unit = (role,field=0)=>({room,memory:{role,field},ticksToLive:500,pos:{x:10,y:10,getDirectionTo:()=>4},
    store:{},getActiveBodyparts:()=>1,move(d){this.lastMove=d;return OK}})
  const tick = (...crew)=>run(sp,{coords:[[[5,5],[40,40]]]},crew,defense)
  return {room,sp,orders,defense,tick,unit}
}
test('no work for unrelated, unowned or protected rooms',()=>{
  const {room,tick,defense,orders}=setup()
  room.controller.my=false
  assert.equal(tick().pause,false)
  room.controller.my=true
  defense.status.threats=0
  assert.equal(tick().phase,'peace')
  defense.status.threats=1
  room.controller.safeMode=150
  assert.equal(tick().phase,'protected')
  assert.equal(orders.length,0)
})
test('pending protection is not active, then normal production resumes even with invaders',()=>{
  const {room,defense,tick,unit}=setup()
  defense.status.safeModeCode=OK
  const team = [unit('m'),unit('c'),unit('u')]
  assert.equal(tick(...team).pause,true)
  assert.equal(team[0].lastMove,4)
  room.controller.safeMode=19999
  Game.time++
  const w = tick(...team)
  assert.equal(w.phase,'protected')
  assert.equal(w.pause || w.blockRemote || w.restart,false)
})
test('evacuation and quiet-period lock suppress both spawn queues, including repeated threats',()=>{
  const {tick,orders,defense}=setup()
  assert.equal(tick().reserve,300)
  for(let t=101;t<=110;t++){
    Game.time=t
    defense.status.threats=+(t===104 || t===107)
    const w=tick()
    assert(w.pause && w.blockRemote)
  }
  assert.equal(orders.length,0)
})
test('a 300 bank funds a shuttle miner, then a small truck before the normal roster',()=>{
  const {tick,defense,room,orders,unit}=setup()
  tick()
  defense.status.threats=0
  Game.time+=4
  assert.equal(tick().order,'m')
  assert.deepEqual(orders[0].body,[WORK,WORK,CARRY,MOVE])
  const m=unit('m'), c=unit('c')
  room.energyAvailable=100
  Game.time+=10
  assert.equal(tick(m).order,'c')
  assert.deepEqual(orders[1].body,[CARRY,MOVE])
  room.energyAvailable=0
  Game.time+=7
  assert.equal(tick(m,c).restart,false)
  assert.equal(orders.length,2)
  assert.equal(Memory.v13e.war,undefined)
})
test('a surviving productive line can feed an upgrader before replacing every miner',()=>{
  const {tick,defense,unit,orders}=setup()
  tick()
  defense.status.threats=0
  Game.time+=4
  const miner=unit('m'), truck=unit('c')
  miner.getActiveBodyparts=p=>p===WORK?5:1
  truck.getActiveBodyparts=p=>p===CARRY?6:1
  assert.equal(tick(miner,truck).order,'u')
  assert.equal(orders[0].memory.role,'u')
})
test('below 300 a light miner can start as soon as 200 energy is available',()=>{
  const {tick,defense,room,orders}=setup()
  tick()
  defense.status.threats=0
  Game.time+=4
  room.energyAvailable=199
  assert.equal(tick().cost,200)
  assert.equal(orders.length,0)
  Game.time++
  room.energyAvailable=200
  assert.equal(tick().spawnCode,OK)
  assert.deepEqual(orders[0].body,[WORK,CARRY,MOVE])
})
test('rebuild a matched line and exclude remote or damaged miners from the local count',()=>{
  const {tick,defense,unit,orders}=setup()
  tick()
  defense.status.threats=0
  Game.time+=4
  const truck=unit('c',1),remote=unit('m'),injured=unit('m')
  remote.memory.remote=true
  injured.getActiveBodyparts=()=>0
  assert.equal(tick(truck,remote,injured).order,'m')
  assert.equal(orders[0].memory.field,1)
  const miner=unit('m',1)
  Game.time+=12
  assert.equal(tick(miner).order,'c')
  assert.equal(orders[1].memory.field,1)
  truck.memory.field=0
  tick(miner,truck)
  assert.equal(truck.memory.field,1)
})
test('no unknown or foreign-owned destination for civilians; recall evacuated workers after clear',()=>{
  const {tick,room,defense,unit,orders}=setup()
  const c=unit('m')
  const next={name:'W2N2',find:()=>[],controller:{owner:{username:'other'}}}
  Game.map.describeExits=name=>name===room.name?{1:next.name}:{5:room.name}
  room.find=id=>id===1?[{x:32,y:0}]:[]
  assert.equal(tick(c).departing,0)
  Game.rooms[next.name]=next
  assert.equal(tick(c).departing,0)
  next.controller={}
  assert.equal(tick(c).departing,1)
  c.room=next
  c.pos.findClosestByPath=()=>({x:32,y:49})
  c.moveTo=p=>c.target=p
  assert.equal(tick(c).evacuated,1)
  defense.status.threats=0
  Game.time+=4
  assert.equal(tick(c,unit('c'),unit('u')).returning,1)
  assert.equal(c.target.y,49)
  assert.equal(orders.length,0)
  c.room=room
  Game.time++
  tick(c,unit('c'),unit('u'))
  assert.equal(c.memory.evacHome,undefined)
})


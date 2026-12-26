'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
Object.assign(global, require('@screeps/common/lib/constants'))
const land = require('../src/territory')
const { run, assignExtra, priority } = require('../src/remote')

const home = 'W2N2', dest = 'W2N3'

class Point {
  constructor(x,y,roomName = dest) {
    Object.assign(this,{x,y,roomName})
  }
  inRangeTo(other,n) {
    return Math.max(Math.abs(this.x-other.x),Math.abs(this.y-other.y)) <= n
  }
  isNearTo(other) {
    return this.inRangeTo(other,1)
  }
}
global.RoomPosition = Point
function fixture() {
  const lists = {}
  const area = {
    name:dest, controller:{pos:new Point(3,5)},
    find: kind => lists[kind] || []
  }
  const info = {
    source:{id:'source', x:9, y:10, post:[9,9], steps:45, cost:48},
    ctrl:{cost:30}
  }
  const truck = (x,y,roomName=home) => ({
    room: {name:roomName}, name:'truck-'+x, pos:new Point(x,y,roomName), ticksToLive:500,
    memory:{role:'rc'}, store:{energy:0, getFreeCapacity:()=>300},
    getActiveBodyparts: part => part===CARRY ? 6 : 0,
  })
  return {lists, area, info, truck}
}

test('a MOVE-only passer causes retreat, short scout retry and requires new delivery evidence',()=>{
  const {lists,area,info} = fixture()
  info.delivered = 35000
  lists[FIND_HOSTILE_CREEPS] = [{body:[{type:MOVE}]}]
  assert.equal(land.inspect(area,'self',info,10),false)
  assert.equal(info.blocked,'passer')
  assert.equal(info.retry,30)
  delete lists[FIND_HOSTILE_CREEPS]
  assert.equal(land.inspect(area,'self',info,20),false)
  assert.equal(land.due(info,29,false),false)
  land.credit(info,200,90,24)
  assert.equal(land.due(info,30,false),true)
  assert.equal(land.inspect(area,'self',info,30),true)
  // Simulate a successful terrain re-survey on this fresh observation.
  delete info.blocked
  assert.equal(land.invest(info,700,10,1200,30).profitable,false)
  land.credit(info,100,110,35)
  assert.equal(info.delivered,35300)
  assert.equal(land.invest(info,700,10,1200,35).profitable,true)
  assert.equal(land.invest(info,700,10,1200,500).profitable,false)
})

test('foreign assets and uncertain units keep full cooldown and a passer cannot shorten it',()=>{
  for (const key of [FIND_HOSTILE_CREEPS,FIND_HOSTILE_STRUCTURES,FIND_HOSTILE_POWER_CREEPS,FIND_HOSTILE_CONSTRUCTION_SITES]) {
    const {area,lists,info}=fixture()
    lists[key]=[{}]
    assert.equal(land.inspect(area,'self',info,10),false)
    assert.equal(info.retry,510)
    delete lists[key]
    lists[FIND_HOSTILE_CREEPS]=[{body:[{type:MOVE}]}]
    assert.equal(land.inspect(area,'self',info,44),false)
    assert.equal(info.retry,510)
    lists[FIND_HOSTILE_CREEPS]=[{body:[{type:MOVE},{type:ATTACK}]}]
    assert.equal(land.inspect(area,'self',info,50),false)
    assert.equal(info.retry,550)
  }
})

test('ownership, expired foreign reservations and current self reservations stay distinct',()=>{
  const {area,info}=fixture()
  area.controller.reservation={ticksToEnd:60, username:'other'}
  assert.equal(land.inspect(area,'self',info,10),false)
  assert.equal(info.owner,'none')
  assert.equal(info.reservation,'other')
  assert.equal(info.reserveEnd,70)
  assert.equal(info.retry,70)
  area.controller.reservation={ticksToEnd:40, username:'self'}
  assert.equal(land.inspect(area,'self',info,70),true)
  assert.equal(info.reservation,'self')
  assert.equal(info.reserved,40)
  delete area.controller.reservation
  area.controller.owner={username:'other'}
  assert.equal(land.inspect(area,'self',info,71),false)
  assert.equal(info.owner,'other')
  assert.equal(info.reservation,'none')
  assert.equal(info.blocked,'owned')
})

test('observed trip time lowers projected throughput and blocks a marginal renewal',()=>{
  const {info}=fixture()
  land.credit(info,300,98,800)
  const initial=land.invest(info,700,10,900,810)
  assert.equal(initial.cycle,99)
  assert(initial.gain > 650)
  assert(initial.profitable)
  land.credit(info,300,220,930)
  const slow=land.invest(info,700,10,900,940)
  assert.equal(slow.cycle,129)
  assert(slow.gain < 650)
  assert(!slow.profitable)
  assert(slow.net < initial.net)
  assert.equal(land.invest(info,700,10,300,940).gain,0)
})

test('a returning scout rechecks a passive sighting during home turnover without funding new workers',()=>{
  const {info}=fixture()
  info.blocked='passer'
  info.seen=80
  info.retry=100
  const sp={room:{name:home,energyCapacityAvailable:700},owner:{username:'self'}}
  global.Game={time:100,rooms:{},map:{describeExits:()=>({[TOP]:dest})}}
  global.Memory={v13e:{outposts:{home,rooms:{[dest]:info},delivered:0}}}
  const moves=[]
  const scout={
    my:true,room:sp.room,pos:new Point(11,4,home),
    memory:{role:'scout',remote:true,v13e:true,gate:{from:home,to:dest,p:[11,0]}},
    moveTo:p=>moves.push([p.x,p.y])
  }
  run(sp,{coords:[[[2,3],[5,6]]]},[scout])
  const s=Memory.v13e.remoteStatus
  assert(!s.ready)
  assert.equal(s.explore,dest)
  assert.equal(s.target,null)
  assert.equal(s.spawned,null)
  assert.deepEqual(moves,[[11,0]])
})

test('a spare hauler visits a secondary backlog only if primary capacity survives',()=>{
  const {lists,area,info,truck}=fixture()
  global.Game={time:1}
  info.spare={id:'alt',x:30,y:30,cost:52}
  lists[FIND_DROPPED_RESOURCES]=[{pos:new Point(31,30),resourceType:RESOURCE_ENERGY,amount:600}]
  const team=[truck(12,3),truck(13,3),truck(14,3)]
  team[0].store.energy=20
  const status={pickup:{ground:0}}
  info.travel=130
  assignExtra(area,home,info,team,status)
  assert.equal(status.diverted,undefined)
  info.travel=100
  assignExtra(area,home,info,team,status)
  assert.equal(status.diverted,team[1].name)
  assignExtra(area,home,info,team,status)
  assert.deepEqual(team.map(t=>t.memory.extra),[undefined,'alt',undefined])
  team[1].store.energy=190
  lists[FIND_DROPPED_RESOURCES]=[]
  assignExtra(area,home,info,team,status)
  assert.equal(team[1].memory.returning,true)
})

test('a vehicle on the same side of the wall books the first pickup stance',()=>{
  const {area,info,truck,lists}=fixture()
  lists[FIND_SOURCES]=[{pos:new Point(9,10)}]
  global.Game={time:1,map:{getRoomTerrain:()=>({get:(x,y)=>x===10 && y<40 ? TERRAIN_MASK_WALL : 0})}}
  const dock={stats:{ground:300},piles:[{left:300,drop:{pos:new Point(11,10)}}]}
  const near=truck(9,11,dest), accessible=truck(16,10,dest)
  assert.equal(priority(area,info.source,dock,[near,accessible]),accessible)
  accessible.store.energy=20
  assert.equal(priority(area,info.source,dock,[near,accessible]),undefined)
})

test('among four neighbors rank by expected income, excluding stale or blocked rooms',()=>{
  const west='W3N2', east='W1N2', south='W2N1'
  const rooms={
    [dest]:{source:{steps:45,cost:48},travel:185,seen:400},
    [west]:{source:{steps:50,cost:51},seen:400},
    [east]:{source:{steps:6,cost:8},seen:100},
    [south]:{source:{steps:7,cost:8},seen:400,blocked:'owned',retry:800},
  }
  const sp={room:{name:home,energyCapacityAvailable:700},owner:{username:'self'},spawning:true}
  const crew=['m','m','c','c','u'].map(role=>({room:sp.room,ticksToLive:1000,memory:{role}}))
  global.Game={time:400,rooms:{},map:{describeExits:()=>({[TOP]:dest,[LEFT]:west,[RIGHT]:east,[BOTTOM]:south})}}
  global.Memory={v13e:{outposts:{home,rooms,delivered:0}}}
  const tick=()=>{run(sp,{coords:[[[2,3],[5,6]]]},crew);return Memory.v13e.remoteStatus.target}
  assert.equal(tick(),west)
  delete rooms[dest].travel
  assert.equal(tick(),dest)
  Game.time=501
  assert.equal(tick(),null)
})

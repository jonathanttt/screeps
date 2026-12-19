'use strict'
const assert = require('node:assert/strict')
const vm = require('node:vm'), test = require('node:test')
const {compile} = require('./build.cjs')
const report = require('./results.json')
const source = process.env.V13_SRC
const home = 'W7N8', shard = 'shard1'
const release = compile(home,shard,source)

function fixture() {
  const pos = (x,y) => ({
    x,y,
    inRangeTo(p,r) {
      p=p.pos||p
      return Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<=r
    },
    isNearTo(p) {return this.inRangeTo(p,1)},
  })
  const pile = (x,y,amount) => ({pos:pos(x,y),resourceType:'energy',amount})
  const feed=pile(12,13,1000), mine=pile(28,21,450)
  const world={drops:[feed,mine]}
  const room={
    name:home,controller:{level:4,pos:pos(12,12),my:true},energyAvailable:700,
    energyCapacityAvailable:700,find:key=>world[key]||[]
  }
  const sp={name:'Alpha',my:true,room,owner:{username:'Local'}}
  const Game={time:1,shard:{name:shard},rooms:{[home]:room},spawns:{Alpha:sp}}
  const Memory={v13e:{},sentinel:22}
  const globals={
    Game,Memory,RESOURCE_ENERGY:'energy',WORK:'work',MOVE:'move',CARRY:'carry',
    CREEP_SPAWN_TIME:3,BODYPART_COST:{carry:50,move:50,work:100},
    FIND_DROPPED_RESOURCES:'drops',FIND_HOSTILE_CREEPS:'hostile',FIND_HOSTILE_POWER_CREEPS:'pc',
    FIND_HOSTILE_STRUCTURES:'hostileStructures',FIND_HOSTILE_CONSTRUCTION_SITES:'hostileSites'
  }
  const cache={}
  function load(name) {
    if(cache[name])return cache[name]
    const module={exports:{}}
    vm.runInNewContext(release.modules[name],{...globals,module,exports:module.exports,require:load})
    return (cache[name]=module.exports)
  }
  const policy=load('review16'),scale=load('scale')
  const P={coords:[[[20,20],[29,21]]],costs:[5,8,0,0,4],steps:[5,8,0,0,4],docks:[[18,20],[27,21]]}
  const fields=P.coords[0].map(([x,y],i)=>({i,delivery:9,weight:6,pos:pos(x,y),bay:pos(...P.docks[i])}))
  const seats=[{p:pos(12,13)},{p:pos(13,14)}]
  function unit(role,field,x,y) {
    const parts=role==='c'?Array(3).fill('carry'):Array(5).fill('work')
    return {room,pos:pos(x,y),store:{energy:0},ticksToLive:1200,
      memory:{role,field,slot:0},body:parts.map(type=>({type})),
      getActiveBodyparts: b=>parts.filter(k=>k===b).length}
  }
  const crew=[unit('m',0,19,20),unit('m',1,28,21),unit('c',0,15,18),unit('c',1,15,19)]
  const sample=()=>policy.sample(sp,P,crew)
  const enable=()=>{Memory.v16Control={home,shard,handover:true,redirect:true}}
  const next=()=>scale.planSpawn({crew,sp,order:null,fields,P,seats,seatCount:seats.length})
  const redirect=(allocation=[6,6])=>policy.redirect(sp,crew[2],0,fields.map(f=>({f})),allocation,
    scale.targetCarry,crew.slice(2),world.drops)
  return {sp,world,Game,Memory,crew,P,room,fields,feed,mine,sample,enable,next,redirect,unit,load}
}

test('fixed V13 source and four checked smoke results with the current module digest',()=>{
  assert.equal(release.upstream,'13u-43f6b1f56d')
  const other=compile('E5N3','shard2',source)
  assert.equal(release.version,other.version)
  assert.equal(Object.keys(release.modules).length,11)
  for(const name of Object.keys(release.modules)){
    if(name==='main')assert.notEqual(release.modules[name],other.modules[name])
    else assert.equal(release.modules[name],other.modules[name])
  }
  assert.throws(()=>compile('not-a-room',shard,source))
  assert.deepEqual(report.map(r=>r.scenario),['fed','dry','near','shift'])
  for(const {ticks,compared,players} of report){
    const [base,monitor,active]=players
    assert.equal(compared,ticks)
    assert.equal(base.version,release.upstream)
    assert.equal(monitor.version,release.version)
    assert.equal(active.version,release.version)
    assert.equal(base.upgrades,monitor.upgrades)
    assert.equal(base.firstSpawn,monitor.firstSpawn)
    assert.equal(base.firstUpgrade,monitor.firstUpgrade)
  }
})

test('keep the original pause, shard and home guards before even sampling',()=>{
  for(const stop of ['paused','shard','owner']){
    const a=fixture()
    if(stop==='paused')a.Memory.v13ePause=true
    if(stop==='shard')a.Game.shard.name='shard0'
    if(stop==='owner')a.room.controller.my=false
    a.load('main').loop()
    assert.equal(a.Memory.v16Review,undefined)
    assert.equal(a.Memory.sentinel,22)
  }
})
test('observer records home stock, walk lead, empty upgrade seats and loaded CARRY',()=>{
  const a=fixture()
  a.crew.push(a.unit('u',1,12,13))
  a.crew[2].store.energy=70
  a.room.storage={store:{energy:2200}}
  a.sample()
  const m=a.Memory.v16Review
  assert.equal(m.controller.work,5)
  assert.equal(m.controller.lead,45)
  assert.equal(m.controller.empty,1)
  assert.equal(m.controller.ground,1000)
  assert.equal(m.energy.storage,2200)
  assert.equal(m.fields[0].loaded,70)
  assert.equal(m.fields[1].pile,450)
  assert.equal(a.next().memory.role,'c')
  a.enable();a.Memory.v16Control.off=true;a.sample()
  assert.equal(a.Memory.v16Review,undefined)
  assert.equal(a.next().memory.role,'c')
})
test('only an opted-in RCL4 order can move ahead of additional CARRY',()=>{
  for(const level of [1,2,3,4,5,6,7,8]){
    const a=fixture()
    a.room.controller.level=level
    a.sample()
    assert.notEqual(a.next()?.memory?.role,'u')
    a.enable()
    assert.equal(a.next()?.memory?.role==='u',level===4)
  }
  for(const bad of [{shard:'shard2'},{home:'E3S4'},{handover:1},{off:true}]){
    const a=fixture();a.enable();Object.assign(a.Memory.v16Control,bad);a.sample()
    assert.equal(a.next().memory.role,'c')
  }
})
test('a real seat must be free and fed; no override for busy spawn, low funds, stale samples or new workers',()=>{
  for(const mutate of [
    a=>a.world.drops=[a.mine],
    a=>a.feed.amount=144,
    a=>a.feed.pos={x:10,y:10,isNearTo:()=>false},
    a=>a.crew.push(a.unit('u',0,12,12)),
    a=>a.crew.push({...a.unit('w',0,12,12),spawning:true}),
    a=>a.sp.spawning={name:'occupied'},
    a=>a.room.energyAvailable=699,
    a=>a.Game.time+=10,
    a=>a.crew[3].ticksToLive=35
  ]){
    const a=fixture();a.enable();a.sample();mutate(a)
    assert.equal(a.next().memory.role,'c')
  }
  const a=fixture()
  a.crew.push({...a.unit('u',0,12,13),ticksToLive:40});a.enable();a.sample()
  const order=a.next()
  assert.equal(order.memory.role,'u');assert.equal(order.memory.slot,1)
  assert.equal(a.next().memory.role,'c')
})
test('foreign units or lost visibility block both optional overrides',()=>{
  for(const cause of ['home-threat','unseen','blocked']){
    const a=fixture();a.enable()
    const target='W7N9'
    if(cause==='home-threat')a.world.hostile=[{}]
    else a.Memory.v13e.outposts={target,rooms:{[target]:{blocked:cause==='blocked'?'reserved':null}}}
    a.sample()
    assert.equal(a.Memory.v16Review.risk,cause)
    assert.equal(a.next().memory.role,'c')
  }
  const a=fixture();a.enable()
  for(const t of [1,11,21,31]){a.Game.time=t;a.sample()}
  a.world.pc=[{}]
  assert.equal(a.next().memory.role,'c')
  assert.equal(a.redirect(),0)
})
test('empty truck shift needs spare capacity and four samples, respects cargo, nearby arrivals and cooldown',()=>{
  const a=fixture()
  for(const t of [1,11,21,31]){a.Game.time=t;a.sample();assert.equal(a.redirect(),0)}
  a.enable();assert.equal(a.redirect([5,6]),0)
  a.crew[2].store.energy=1;assert.equal(a.redirect(),0)
  a.crew[2].store.energy=0
  const away=a.crew[3].pos
  a.crew[3].pos=a.fields[1].bay;assert.equal(a.redirect(),0)
  a.crew[3].pos=away;assert.equal(a.redirect(),1)
  a.Game.time++;assert.equal(a.redirect(),0)
})
test('unavailable observer data leaves the original plan intact',()=>{
  const a=fixture();a.enable();a.room.find=()=>{throw Error('no vision')};a.sample()
  assert.equal(a.Memory.v16Review.error,'no vision')
  assert.equal(a.next().memory.role,'c');assert.equal(a.redirect(),0)
})

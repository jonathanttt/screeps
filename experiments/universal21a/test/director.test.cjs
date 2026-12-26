'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {run}=require('../src/director')

function fixture() {
  Object.assign(globalThis,{
    RESOURCE_ENERGY:'energy',FIND_SOURCES:1,FIND_HOSTILE_CREEPS:2,
    WORK:'work',CARRY:'carry',ATTACK:'attack',RANGED_ATTACK:'ranged_attack',
    CREEP_LIFE_TIME:1500,BODYPART_COST:{work:100,carry:50,move:50},
    STRUCTURE_TOWER:'tower',CONSTRUCTION_COST:{tower:5000},
    Memory:{v13e:{outposts:{rooms:{},spent:0,delivered:0}}}
  })
  const ctrl={level:4,progressTotal:405000,progress:500,safeMode:0}
  const mine={energy:3000,id:'local'}
  const host=[], near=[]
  const room={name:'home',controller:ctrl,energyCapacityAvailable:800,energyAvailable:800,
    storage:{my:true,isActive:()=>true,store:{energy:18000}},
    find:k=>k===FIND_SOURCES?[mine]:host}
  globalThis.Game={time:1,map:{describeExits:()=>({1:'next'})},
    rooms:{home:room,next:{find:()=>near}}}
  const unit=(role,...parts)=>({room,memory:{role},ticksToLive:500,
    body:parts.map(type=>({type,hits:100}))})
  const crew=[unit('m','work'),unit('c','carry'),unit('u','work','work')]
  const out=Memory.v13e.outposts
  const defense={enabled:true,status:{towers:1,threats:0}}
  const war={}
  function step(before={}) {
    const r=run({room},{coords:[[1,2]]},crew,defense,war,before)
    assert.deepEqual(JSON.parse(JSON.stringify(r)),r)
    assert(Number.isInteger(r.workCap)&&r.workCap>=0)
    assert(Number.isInteger(r.buffer)&&r.buffer>=0)
    Game.time++
    return r
  }
  function target(name='next') {
    out.target=name
    return out.rooms[name]={seen:Game.time,path:['home',name],source:{cost:41},value:1,spent:300,delivered:0}
  }
  return {room,ctrl,unit,crew,out,defense,war,host,near,step,target,mine}
}

test('opening remains open to scouting and first dispatch without a Storage',()=>{
  const {room,ctrl,crew,step,target}=fixture()
  delete room.storage
  ctrl.level=2
  room.energyCapacityAvailable=450
  const first=crew.splice(0)
  const d=step()
  assert.deepEqual([d.mode,d.remote,d.buffer],['economy','open',0])
  crew.push(...first)
  target()
  const ex=step()
  assert.deepEqual([ex.mode,ex.reason,ex.remote],['expand','trial','open'])
})

test('unarmed visitor, allied fighter, neighboring fighters and active route are distinct',()=>{
  const {host,near,unit,step,target}=fixture()
  host.push(unit('visitor','move'))
  const friend=unit('ally','attack')
  friend.owner={username:'friend'}
  Memory.v13eDefense={allies:['friend']}
  near.push(friend)
  const d=step()
  assert.deepEqual([d.mode,d.metrics.visitors,d.metrics.nearby],['economy',1,0])
  near.push(unit('hostile','ranged_attack'))
  const watch=step()
  assert.deepEqual([watch.reason,watch.remote,watch.metrics.nearby],['watch','open',1])
  target()
  const risk=step()
  assert.deepEqual([risk.reason,risk.remote,risk.metrics.route],['route','hold',1])
  near.length=0
  target('alternative')
  assert.equal(step().remote,'open')
})

test('evacuation overrides downgrade, upgrades resume after the actual peak is regained',()=>{
  const {defense,step,ctrl,war,crew}=fixture()
  defense.status.threats=1
  const attack=step({room:'home',rcl:5})
  assert.deepEqual([attack.mode,attack.remote,attack.peak],['emergency','recall',5])
  defense.status.threats=0
  war.pause=true
  assert.equal(step().reason,'clearance')
  war.pause=false
  war.restart=true
  assert.equal(step().mode,'rebuild')
  war.restart=false
  assert.equal(step().mode,'recover')
  ctrl.level=5
  assert.equal(step().reason,'cooldown')
  Game.time=302
  assert.equal(step().mode,'economy')
  crew.shift()
  assert.equal(step().reason,'broken')
})

test('safe mode without attackers does not throttle economic growth',()=>{
  const {ctrl,step,defense}=fixture()
  ctrl.safeMode=2500
  ctrl.progress=404950
  assert.equal(step().mode,'economy')
  defense.status.threats=1
  const race=step()
  assert.deepEqual([race.mode,race.remote,race.buffer],['sprint','hold',1500])
  assert(race.metrics.eta>race.metrics.ready)
  ctrl.safeMode=race.metrics.ready
  assert.equal(step().reason,'protected')
  ctrl.safeMode=0
  assert.equal(step().mode,'emergency')
})

test('no sprint without an attainable tower or sufficient funds',()=>{
  const {ctrl,step,room,defense}=fixture()
  ctrl.safeMode=2500
  defense.status.threats=1
  assert.equal(step().mode,'reserve')
  ctrl.progress=404950
  defense.status.towers=0
  assert.equal(step().mode,'reserve')
  defense.status.towers=1
  room.storage.store.energy=500
  assert.equal(step().mode,'reserve')
  room.storage.store.energy=18000
  ctrl.level=5
  assert.equal(step().mode,'reserve')
})

test('two poor 500-tick windows pause the line temporarily, without penalizing a new one',()=>{
  const {target,step}=fixture()
  const info=target()
  for(let i=0;i<1000;i++){
    info.seen=Game.time
    assert.equal(step().remote,'open')
  }
  const failed=step()
  assert.deepEqual([failed.remote,failed.reason],['hold','loss'])
  target('another')
  assert.equal(step().reason,'trial')
  assert(JSON.stringify(Memory.v13e.director).length<1300)
})

test('net counts only observed deltas and never interprets regeneration as mining',()=>{
  const {mine,out,step}=fixture()
  out.delivered=10000
  out.spent=5000
  step()
  mine.energy-=10
  out.delivered+=100
  out.spent+=50
  const d=step()
  assert.deepEqual([d.metrics.home,d.metrics.inbound,d.metrics.remoteNet],[10,100,50])
  mine.energy=3000
  assert.equal(step().metrics.home,5)
  Game.time+=30
  out.delivered+=500
  const after=step()
  assert.deepEqual([after.metrics.home,after.metrics.inbound],[0,0])
})

test('measured net shortfall protects a depleted stock and releases after replenishment',()=>{
  const {step,room}=fixture()
  room.storage.store.energy=20
  for(let i=0;i<500;i++) assert.equal(step().mode,'economy')
  assert.equal(step().reason,'cash')
  room.storage.store.energy=4000
  assert.equal(step().mode,'economy')
})

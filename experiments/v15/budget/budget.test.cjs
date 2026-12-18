'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const base=require('../../v14/plan.cjs')
const {install}=require('./install.cjs')
class RoomPosition{
  constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}
  getRangeTo(t){const p=t.pos||t;return Math.max(Math.abs(this.x-p.x),Math.abs(this.y-p.y))}
  isNearTo(t){return this.getRangeTo(t)<=1}
}
function setup(seed=269994){
  const g=base.prepare(seed,'open','v14b'),p=g.players[0],bot=install(g.modules[0],p)
  const game={time:80,creeps:{}},memory={}
  const context=vm.createContext({
    Game:game,Memory:memory,RoomPosition,RESOURCE_ENERGY:'energy',WORK:'work',CARRY:'carry',MOVE:'move',CLAIM:'claim',
    BODYPART_COST:{work:100,carry:50,move:50,claim:600},CREEP_SPAWN_TIME:3,OK:0,
    FIND_STRUCTURES:'structures',FIND_MY_STRUCTURES:'own',FIND_MY_CONSTRUCTION_SITES:'sites',
    STRUCTURE_STORAGE:'storage',STRUCTURE_ROAD:'road',STRUCTURE_EXTENSION:'extension'
  })
  const mods={transit:{gates:()=>[]}}
  function load(name){
    if(!mods[name]){
      const m={exports:{}}
      vm.runInContext('(function(require,module,exports){'+bot[name]+'\n})',context)(load,m,m.exports)
      mods[name]=m.exports
    }
    return mods[name]
  }
  const room={name:p.rooms[0],controller:{level:4,pos:new RoomPosition(...p.controllers[0],p.rooms[0])},
    energyCapacityAvailable:700,energyAvailable:700,storage:{pos:new RoomPosition(4,4,p.rooms[0]),
    store:{energy:1200,getFreeCapacity:()=>990000}}}
  const sp={room,pos:new RoomPosition(...p.spawn,p.rooms[0]),owner:{username:'Me'},store:{energy:300,getFreeCapacity:()=>0}}
  return {p,game,memory,load,b:load('budget'),room,sp}
}
test('before RCL4 there is no budget intervention or schedule-based alert',()=>{
  const {b,memory,room,sp}=setup()
  room.controller.level=3
  assert.equal(b.plan(sp,[],false),null)
  assert.equal(memory.budget15,undefined)
})
test('a replacement cycle counts only home production, ignoring near-death and recalled remote workers',()=>{
  const {b,room,sp}=setup()
  const crew=Array.from({length:5},()=>({memory:{role:'m',field:0,key:'m'},body:Array(5).fill({type:'work'}),ticksToLive:200}))
  crew.push({...crew[0],ticksToLive:40},{...crew[0],memory:{role:'c',field:1,key:'rc2-0'}})
  assert.equal(b.oneCycle(crew),4850)
  assert.equal(b.plan(sp,crew,true).target,4850)
  room.controller.level=5
  assert.equal(b.plan(sp,crew,true).target,14550)
})
test('alert cuts discretionary upgrading, prioritises restarts, then resumes as stock and reservation recover',()=>{
  const {b,game,memory,room,sp}=setup()
  const depot=room.storage
  room.storage=null
  assert.equal(b.plan(sp,[],true).phase,'build')
  room.storage=depot
  assert.equal(b.plan(sp,[],true).phase,'save')
  memory.alert15=true
  room.storage.store.energy=200
  assert.equal(b.plan(sp,[],false).work,5)
  assert.equal(memory.budget15.phase,'alert')
  game.time++
  memory.alert15=false
  assert.equal(b.plan(sp,[],false).phase,'recover')
  game.time+=500
  room.storage.store.energy=9000
  assert.equal(b.plan(sp,[],true).phase,'grow')
  assert.equal(memory.budget15.work,35)
})
test('deposits require a real loaded hauler and an accepted transfer at the warehouse',()=>{
  const {b,memory,game,sp}=setup()
  const budget=b.plan(sp,[],false)
  let moved=0,transfer=0
  const tr={ticksToLive:300,store:{energy:300},memory:{},pos:new RoomPosition(6,4),transfer:(target,res,n)=>{
    assert.equal(target,sp.room.storage);assert.equal(res,'energy');transfer=n;return 0
  }}
  const save=()=>b.save(tr,sp,()=>moved++,{divert(){}},false)
  assert.equal(save(),false)
  budget.credit=300
  assert.equal(save(),true)
  assert.equal(moved,1)
  assert.equal(transfer,0)
  game.time++
  tr.pos.x=5
  assert.equal(save(),'empty')
  assert.equal(transfer,300)
  assert.equal(memory.budget15.deposits,300)
})
test('a normal spawn trough does not empty the vault, long shortages or alerts mobilise a courier',()=>{
  const {b,game,memory,sp,room}=setup()
  room.energyAvailable=0
  let total=0
  game.creeps.q={memory:{infra:true,role:'q'},pos:new RoomPosition(4,3),store:{energy:0,getFreeCapacity:()=>150},withdraw:(storage,res,n)=>{
    assert.equal(storage,room.storage);assert.equal(res,'energy');total+=n;return 0
  }}
  const tick=()=>{game.time++;b.plan(sp,[],false);b.supply(sp,()=>{},new Set(),700)}
  for(let i=1;i<50;i++)tick()
  assert.equal(total,0)
  tick();assert.equal(total,150)
  room.energyAvailable=700
  b.plan(sp,[],false)
  room.energyAvailable=0;memory.alert15=true
  tick();assert.equal(total,300)
  assert.equal(memory.budget15.withdrawals,300)
})
test('RCL4 builds a real site outside planned paths and suspends construction in danger',()=>{
  for(const seed of [906579,269994]){
    const {sp,p,room,load,memory}=setup(seed)
    room.storage=null
    const buildings=Array.from({length:8},(_,i)=>({structureType:'road',hits:3000,hitsMax:3000,pos:new RoomPosition(i,2)}))
    room.find=k=>k==='structures'?buildings:[]
    let site
    room.createConstructionSite=(pos,type)=>{site={pos,type};return 0}
    const home=p.coords[0].map(([x,y])=>({pos:new RoomPosition(x,y),bay:new RoomPosition(x,y),posts:[]}))
    const crew=Array.from({length:12},()=>({room,pos:sp.pos,memory:{},store:{energy:0}}))
    const run=()=>load('infra').run({home,sp,crew,P:p,remote:[]})
    memory.alert15=true
    run();assert.equal(site,undefined)
    memory.alert15=false
    assert.equal(run().memory.role,'b')
    assert.equal(site.type,'storage')
    assert(site.pos.getRangeTo(sp)>=2)
    assert(!p.routes.flat().some(([j,x,y])=>!j&&x===site.pos.x&&y===site.pos.y))
  }
})
test('keep one controller worker ahead of extra trucks while miners and two home trucks are alive',()=>{
  const {b,sp,p,load}=setup()
  const crew=[]
  for(const i of [0,1])for(const role of ['m','c'])
    crew.push({memory:{field:i,key:role+i+'-0',slot:0,role},ticksToLive:650,body:Array(5).fill({type:role==='m'?'work':'carry'})})
  const fields=[0,1].map(i=>({i,j:0,delivery:40}))
  const next=()=>load('scale').planSpawn({sp,crew,mask:0,fields,P:p})
  assert.equal(next().memory.role,'c')
  b.plan(sp,crew,false)
  assert.equal(next().memory.role,'u')
})

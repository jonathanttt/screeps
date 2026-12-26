'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
class Point {
  constructor(x,y,roomName='W4N2') { Object.assign(this,{x,y,roomName}) }
  getRangeTo(p) { p=p.pos||p; return Math.max(Math.abs(p.x-this.x),Math.abs(p.y-this.y)) }
  inRangeTo(p,r) { return this.getRangeTo(p)<=r }
  isNearTo(p) { return this.inRangeTo(p,1) }
}
function fixture() {
  const Game = {time: 1000}
  const Memory = {v13e: {},v13eStatus: {decision:{mode:'economy',workCap:20,buffer:3000}}}
  const context = vm.createContext({
    Memory,Game,RoomPosition: Point,RESOURCE_ENERGY:'energy',CREEP_SPAWN_TIME:3,
    CREEP_LIFE_TIME:1500,CARRY_CAPACITY:50,WORK:'work',CARRY:'carry',MOVE:'move',
    BODYPART_COST:{move:50,carry:50,work:100},OK:0,ERR_NO_PATH:-2,ERR_INVALID_TARGET:-7,
    STRUCTURE_TOWER:'tower',STRUCTURE_STORAGE:'storage',STRUCTURE_EXTENSION:'extension',
    STRUCTURE_ROAD:'road',CONTROLLER_STRUCTURES:{tower:{3:1,4:1,5:2}},
    FIND_STRUCTURES:1,FIND_MY_CONSTRUCTION_SITES:2
  })
  const cache = {}
  function load(name) {
    if (!cache[name]) {
      const code=fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8')
      const entry = cache[name] = {exports:{}}
      vm.runInContext('(function(module,exports,require){'+code+'\n})',context)(entry,entry.exports,load)
    }
    return cache[name].exports
  }
  const e = load('economy')
  const vault={pos:new Point(11,10),my:true,isActive:()=>true,store:{energy:3200,getFreeCapacity:()=>1e5}}
  const structures=[], sites=[], created=[]
  const room={name:'W4N2',controller:{pos:new Point(20,15),level:4,progress:0,progressTotal:405000},
    storage:vault,energyAvailable:700,energyCapacityAvailable:700,find:id=>id===1?structures:sites,
    createConstructionSite:(p,type)=>{created.push(type);return 0}}
  const sp={pos:new Point(10,10),room,store:{energy:300,getFreeCapacity:()=>0}}
  const P={steps:[8,8,0,0,10],costs:[8,8,0,0,10],terrain:['0'.repeat(2500)],routes:[]}
  const fields=[0,1].map(i=>({i,weight:8,delivery:8,pos:new Point(30+i,30),bay:new Point(30+i,31),posts:[]}))
  const crew=[]
  function add(role,field,slot) {
    const c={name:role+field+slot,room,pos:new Point(10,10),memory:{role,field,slot},
      store:{energy:0,getFreeCapacity:()=>300},ticksToLive:1200,
      body:Array(role==='c'?6:5).fill({type:role==='c'?'carry':'work'})}
    crew.push(c)
    return c
  }
  for(const i of [0,1]) {add('m',i,0);add('c',i,0)}
  const plan=(order)=>load('scale').planSpawn({sp,fields,P,seatCount:10,crew,order})
  const build=()=>load('infra').run({sp,crew,P,home:fields,local:crew,defense:{enabled:true,status:{}}})
  const start=(stock=0,war={})=>e.start(sp,[],[{amount:stock}],war)
  return {Game, Memory, load, e, sp, room, vault, P, fields, structures, created, add, crew, plan, build, start}
}

test('early roster and wartime restart keep their original owners',()=>{
  const x=fixture()
  x.room.controller.level=2
  x.start(0,{restart:true})
  assert.equal(x.e.current(),undefined)
  assert.equal(x.plan(),null)
  x.room.controller.level=4
  x.Memory.v13eStatus.decision.workCap=0
  x.start()
  assert.equal(x.plan().idle,true)
  x.crew.length=0
  x.room.energyAvailable=300
  assert.equal(x.plan().memory.role,'m')
})

test('observed supply debits old stock and blocks discretionary workers but never imminent succession',()=>{
  const x=fixture()
  x.start(600)
  x.Game.time+=300
  x.room.controller.progress=2400
  x.start()
  assert.equal(x.e.current().rate,6)
  x.add('u',0,0)
  assert.equal(x.plan().memory.role,'u')
  const second=x.add('u',1,1)
  assert.equal(x.plan().idle,true)
  assert.equal(x.e.current().fund,false)
  second.ticksToLive=20
  assert.equal(x.plan().urgent,true)
  second.ticksToLive=1200
  x.Memory.v13eStatus.decision.mode='sprint'
  x.start()
  assert.equal(x.plan().memory.role,'u')
  x.Memory.v13eStatus.decision.workCap=10
  x.start()
  assert.equal(x.plan().idle,true)
})

test('RCL 3 extra transport uses the existing fleet observation and ends on queue or RCL 4',()=>{
  const x=fixture()
  const line={last:{reason:'backlog'},pile:600,waiting:1}
  x.Memory.v13e.fleet16={tick:x.Game.time,lines:[line]}
  x.room.controller.level=3
  x.start()
  assert.equal(x.e.carry(x.sp,x.fields[0],6,8),12)
  line.waiting=2
  assert.equal(x.e.carry(x.sp,x.fields[0],6,8),8)
  line.waiting=1
  x.room.controller.level=4
  assert.equal(x.e.carry(x.sp,x.fields[0],6,8),8)
  x.Memory.v13eStatus.decision.mode='reserve'
  x.start()
  assert.equal(x.e.carry(x.sp,x.fields[0],6,8),6)
})

test('warehouse keeps normal floor, releases defense funds, never recycles a withdrawal',()=>{
  const x=fixture()
  const t=x.crew[1], amounts=[]
  t.withdraw=(v,k,n)=>{amounts.push(n);return 0}
  x.start()
  assert.equal(x.e.draw(x.sp,[t],600,null),t)
  assert.deepEqual(amounts,[200])
  x.vault.store.energy=1000
  x.start()
  assert.equal(x.e.draw(x.sp,[t],600,null),undefined)
  x.e.draw(x.sp,[t],500,{status:{threats:1}})
  assert.deepEqual(amounts,[200,300])
  x.start(200)
  t.store.energy=300
  assert.equal(x.e.save(x.sp,t),false)
  delete t.memory.fromStorage
  t.transfer=(v,k,n)=>{amounts.push(n);return 0}
  assert.equal(x.e.save(x.sp,t),true)
  assert.deepEqual(amounts,[200,300,300])
  assert.equal(x.e.current().action,'deposit')
  assert.equal(x.e.save(x.sp,t),false)
})

test('loaded routing prices fatigue, paved candidates require delay and shared service improves access',()=>{
  const x=fixture()
  x.start()
  const t=x.crew[1], dest=new Point(25,20)
  t.store.energy=300
  t.getActiveBodyparts=()=>6
  t.moveTo=(p,opts)=>opts
  const opts=x.e.loadedGo(t,dest,1)
  assert.equal(opts.plainCost,1)
  assert.equal(opts.swampCost,5)
  t.getActiveBodyparts=()=>3
  assert.equal(x.e.loadedGo(t,dest,1).plainCost,2)
  const layout=x.load('layout21')
  t.pos=new Point(12,10)
  const state={heat:{512:20},last:{[t.name]:511}}
  t.fatigue=24
  for(let i=0;i<3;i++) {
    x.Game.time+=10
    layout.observe(state,[t],x.room)
  }
  assert.equal(state.layout21.slow,12)
  assert.equal(layout.road(state,x.room,x.sp,x.P,[],new Set()).x,12)
  const score=layout.access(new Point(12,10),[new Point(11,10)],x.sp,x.P.terrain[0],
    [{pos:new Point(12,11)}],[])
  assert.equal(score,4)
})

test('tower precedes warehouse and unsafe rooms issue no new warehouse order',()=>{
  const x=fixture()
  delete x.room.storage
  x.add('u',0,0);x.add('u',1,1)
  for(let i=0;i<8;i++)x.structures.push({structureType:'extension',pos:new Point(5+i,5)})
  x.start()
  assert.equal(x.build().tower,true)
  x.structures.push({structureType:'tower',my:true,pos:new Point(3,3)})
  x.Memory.v13eStatus.decision.mode='sprint'
  x.start()
  x.build()
  assert.deepEqual(x.created,['tower'])
  x.Memory.v13eStatus.decision.mode='economy'
  x.start()
  assert.equal(x.build().memory.role,'b')
  assert.deepEqual(x.created,['tower','storage'])
})

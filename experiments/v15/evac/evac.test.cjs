'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {install}=require('./install.cjs')
const {prepare}=require('../../v14/plan.cjs')

// Compile the same generated sources as the game, passing the fixture as
// local bindings. This leaves the global scope clean for other simulations.
function make(seed=269994,combined=false) {
  const g=prepare(seed,'open','v14b'),p=g.players[0],bot=g.modules[0]
  install(bot,p)
  if(combined)require('../budget/install.cjs').install(bot,p)
  const walks=[],orders=[],Game={time:19,creeps:{},flags:{},rooms:{}},Memory={creeps:{}}
  class RoomPosition {
    constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}
  }
  const stock=(energy,cap=300)=>({energy,getFreeCapacity:()=>cap-energy})
  const room=Game.rooms[p.rooms[0]]={name:p.rooms[0],controller:{level:4},energyAvailable:700,
    energyCapacityAvailable:700,find:()=>[]}
  const sp={room,pos:new RoomPosition(...p.spawn,room.name),store:stock(300),owner:{username:'West'},
    spawnCreep:(body,name)=>orders.push(name)}
  Game.spawns={Spawn1:sp}
  const out=Game.rooms[p.rooms[1]]={name:p.rooms[1],controller:{},find:()=>[]}
  const constants={Game,Memory,RoomPosition,RESOURCE_ENERGY:'energy',WORK:'work',MOVE:'move',
    CARRY:'carry',CLAIM:'claim',BODYPART_COST:{work:100,carry:50,move:50,claim:600},
    FIND_DROPPED_RESOURCES:1,FIND_SOURCES:2,FIND_STRUCTURES:3,FIND_MY_CONSTRUCTION_SITES:4,
    STRUCTURE_ROAD:'road',STRUCTURE_EXTENSION:'extension',STRUCTURE_STORAGE:'storage',OK:0}
  const cache={plan:p,transit:{gates:i=>p.fieldGates[i],go:(c,to,r,i)=>walks.push([c.name,to.roomName,r,i])}}
  function load(key){
    if(cache[key])return cache[key]
    const mod={exports:{}}
    new Function('module','exports','require',...Object.keys(constants),bot[key])(mod,mod.exports,load,...Object.values(constants))
    return cache[key]=mod.exports
  }
  function creep(name,memory,loc=out,energy=0){
    return Game.creeps[name]={name,memory,room:loc,store:stock(energy),body:[],
      pos:{isNearTo:()=>true,x:1,y:1},ticksToLive:200}
  }
  function warn(){
    Game.flags.OffsiteAlert={name:'OffsiteAlert'}
    load('evac').begin(sp)
  }
  return {p,bot,walks,orders,Game,Memory,sp,room,stock,creep,load,warn,cache}
}

test('both sides of long and short routes accept the installation',()=>{
  for(const seed of [906579,269994]){
    const g=prepare(seed,'open','v14b')
    for(const [i,b] of g.modules.entries()){
      install(b,g.players[i])
      for(const source of Object.values(b))new Function('require','exports','module',source)
    }
    assert.deepEqual(g.modules[0].adaptive,g.modules[1].adaptive)
  }
})
test('a flag closes dispatch until a fresh observation, without forging a claim',()=>{
  const {load,sp,creep,warn,Memory,Game,room}=make(),evac=load('evac')
  const c=creep('driver',{role:'c',field:3}),intel={seen:Game.time,blocked:false}
  evac.begin(sp)
  assert.equal(evac.guard(intel),intel)
  warn()
  assert.equal(Memory.evac15.recalls,1)
  assert.equal(evac.guard(intel).blocked,true)
  assert.equal(intel.blocked,false)
  c.room=room
  Game.time++
  evac.begin(sp)
  assert.equal(Memory.evac15.safe,Game.time)
  assert.equal(Memory.evac15.lastAway,Game.time-1)
  delete Game.flags.OffsiteAlert
  Game.time++
  evac.begin(sp)
  assert.equal(Memory.alert15,false)
  assert.equal(evac.guard(intel).blocked,true)
  assert.equal(evac.guard({blocked:true,seen:Game.time}).blocked,true)
  evac.record(0)
  assert.equal(Memory.evac15.reopened,undefined)
  Game.time++
  assert.equal(evac.guard({blocked:false,seen:Game.time}).blocked,false)
  evac.record(12)
  assert.equal(Memory.evac15.reopened,Game.time)
})
test('the generated loop recalls miners, empty haulers, scouts and reservers before dispatch',()=>{
  const {load,cache,creep,Game,Memory,room,walks,orders}=make()
  const c=creep('rc3-1',{key:'rc3-1',role:'c',field:3,slot:1})
  creep('rm2-0',{key:'rm2-0',role:'m',field:2,slot:0})
  creep('s',{scout:true})
  creep('v',{infra:true,role:'v'})
  Game.flags.OffsiteAlert={}
  Memory.dispatch={mask:12}
  // No local miners, so the real spawn policy requests a home truck.
  cache.dock={select:()=>null}
  load('main').loop()
  assert.equal(Memory.alert15,true)
  assert.equal(Memory.dispatch.mask,0)
  assert.equal(Memory.roi.mask,0)
  assert.deepEqual(walks.map(row=>row[0]).sort(),['rc3-1','rm2-0','s','v'])
  assert(walks.every(row=>row[1]===room.name))
  assert(orders.length>0 && orders.every(name=>/^c[01]/.test(name)))
  delete Game.creeps.s
  assert.equal(load('scout').needed([c]),false)
  delete Game.flags.OffsiteAlert
  load('evac').begin(Game.spawns.Spawn1)
  assert.equal(load('scout').needed([c]),true)
})
test('a returning hauler unloads before reuse and clears stale remote bookkeeping',()=>{
  const {load,warn,sp,room,creep,stock,Memory}=make()
  const m={field:3,slot:1,key:'rc3-1',role:'c',roiCargo:225,tripStart:5,dock:1}
  const c=creep('truck',m,room,225)
  warn()
  room.storage={store:stock(100,5000)}
  let unloaded
  c.transfer=target=>{unloaded=target}
  const work=()=>load('evac').homeDuty(c,sp,[{i:0},{i:1}],[c],()=>assert.fail())
  assert(work())
  assert.equal(unloaded,room.storage)
  assert.equal(m.field,3)
  assert.equal(Memory.evac15.reused,0)
  c.store=stock(0)
  assert(work())
  assert.equal(m.field,1)
  assert.equal(m.roiCargo,undefined)
  assert.equal(m.dock,undefined)
  assert.equal(Memory.evac15.reused,1)
})
test('only a healthy worker fills an unoccupied miner post',()=>{
  const {load,sp,warn,room,creep,Memory}=make()
  const local=creep('m0',{role:'m',field:0},room)
  const c=creep('rm2',{role:'m',field:2},room)
  warn()
  c.getActiveBodyparts=()=>5
  const work=()=>load('evac').homeDuty(c,sp,[{i:0},{i:1}],[c,local])
  c.ticksToLive=50
  assert.equal(work(),false)
  c.ticksToLive=201
  assert(work())
  assert.equal(c.memory.field,1)
  assert.equal(c.memory.key,'m1-0')
  assert.equal(Memory.evac15.replaced,1)
})
test('the same tick alarm affects the integrated budget and a new sighting reopens dispatch',()=>{
  const {load,cache,creep,Game,Memory,room,sp,p,bot}=make(269994,true)
  // Expose the actual dispatcher from the generated module in this fixture only.
  bot.adaptive+='\nexports.testDispatch=dispatch'
  const money=load('budget'),evac=load('evac')
  cache.dock={select:()=>null}
  Game.flags.OffsiteAlert={}
  load('main').loop()
  assert.equal(Memory.budget15.phase,'alert')
  delete Game.flags.OffsiteAlert
  delete Game.rooms[p.rooms[1]]
  Game.time++
  evac.begin(sp)
  const ready=[]
  for(let i=0;i<2;i++)for(const role of ['m','c'])for(let slot=0;slot<2;slot++)
    ready.push(creep(role+i+'-'+slot,{field:i,role,slot},room))
  const check=()=>load('adaptive').testDispatch(ready,sp,evac.guard(load('scout').observe(sp)))
  assert.equal(check(),0)
  assert.equal(money.plan(sp,ready,false).phase,'recover')
  Game.time++
  Game.rooms[p.rooms[1]]={name:p.rooms[1],controller:{}}
  const mask=check()
  evac.record(mask)
  assert(mask&12)
  assert.equal(Memory.evac15.reopened,Game.time)
})

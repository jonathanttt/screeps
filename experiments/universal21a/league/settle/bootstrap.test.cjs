'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {run}=require('./bootstrap.js')
const plan={home:'E53N17',room:'E53N16',x:43,y:21}
class Position{
  constructor(x,y,roomName=plan.room){Object.assign(this,{x,y,roomName})}
  getRangeTo(t){
    const p=t.pos||t
    return Math.max(Math.abs(p.x-this.x),Math.abs(p.y-this.y))
  }
  isNearTo(t){return this.getRangeTo(t)<=1}
  inRangeTo(t,r){return this.getRangeTo(t)<=r}
}
function setup(){
  const calls=[]
  function room(name){
    const lists={}
    return {name,lists,find:k=>lists[k]||[],controller:{my:true,level:1,owner:{username:'me'},pos:new Position(25,30,name)},
      createConstructionSite:(...a)=>{calls.push(['site',...a]);return 0}}
  }
  const home=room(plan.home),target=room(plan.room)
  Object.assign(global,{Memory:{},RoomPosition:Position,
    Game:{time:100,rooms:{[home.name]:home,[target.name]:target},creeps:{},gcl:{level:2}},
    CONTROLLER_DOWNGRADE:{1:10000},ERR_GCL_NOT_ENOUGH:-15,
    STRUCTURE_SPAWN:'spawn',STRUCTURE_TOWER:'tower',RESOURCE_ENERGY:'energy',ATTACK:'attack',RANGED_ATTACK:'ranged',
    FIND_SOURCES:'sources',FIND_HOSTILE_CREEPS:'foes',FIND_HOSTILE_STRUCTURES:'enemy',
    FIND_MY_SPAWNS:'spawns',FIND_MY_CONSTRUCTION_SITES:'sites',FIND_DROPPED_RESOURCES:'drops'})
  target.lists.sources=[{id:'A',pos:new Position(44,8),energy:3000},{id:'B',pos:new Position(39,40),energy:3000}]
  function add(name,x,y,energy=0,pioneerJob){
    const c=Game.creeps[name]={my:true,name,pos:new Position(x,y),room:target,memory:{
      settler:name==='claim'?'claim':'pioneer',colony:plan.room,pioneerJob},
      store:{energy,getFreeCapacity:()=>200-energy}}
    for(const a of ['moveTo','claimController','transfer','build','harvest','pickup','upgradeController'])
      c[a]=t=>{calls.push([name,a,t]);return 0}
    return c
  }
  return {add,home,target,calls,ctrl:target.controller}
}
test('only assigned settlers may act, and claims require GCL and neutral or own-reserved controller',()=>{
  const {add,ctrl,calls}=setup()
  ctrl.my=false
  delete ctrl.owner
  add('claim',24,30)
  add('off',24,30).memory.colony='other'
  add('other',24,30).memory.settler='scout'
  Game.gcl.level=1
  assert.equal(run(plan).phase,'gcl')
  Game.gcl.level=2
  ctrl.reservation={username:'guest'}
  assert.equal(run(plan).phase,'foreign')
  ctrl.reservation.username='me'
  assert.equal(run(plan).phase,'claim')
  assert.deepEqual(calls.map(x=>x.slice(0,2)),[['claim','moveTo'],['claim','moveTo'],['claim','claimController']])
})
test('civilians withdraw and do not immediately re-enter combat',()=>{
  const {add,calls,target}=setup()
  target.lists.foes=[{getActiveBodyparts:()=>1}]
  add('a',22,24)
  assert.equal(run(plan).phase,'unsafe')
  target.lists.foes=[]
  Game.time+=5
  assert.equal(run(plan).phase,'unsafe')
  assert.ok(calls.every(x=>x[1]==='moveTo'&&x[2].roomName===plan.home))
})
test('unknown room and edge movement use a destination inside the target room',()=>{
  const {add,calls,home}=setup()
  const c=add('claim',25,49)
  c.room=home
  delete Game.rooms[plan.room]
  assert.equal(run(plan).phase,'travel')
  assert.equal(calls[0][2].roomName,plan.room)
  assert.equal(calls[0][2].x,plan.x)
})
test('one generalist builds a site and can harvest on its own',()=>{
  const {add,calls}=setup()
  add('p',45,7)
  run(plan)
  assert.deepEqual(calls[0],['site',43,21,'spawn'])
  assert.equal(calls[1][1],'harvest')
})
for(const pair of [true,false])test((pair?'specialist':'generalist')+' supports two simultaneous mines, build and upgrade',()=>{
  const {target,add,calls,ctrl}=setup()
  target.lists.sites=[{structureType:'spawn',pos:new Position(43,21),progress:1}]
  add('a',45,7,50,pair?'drill':null)
  add('b',40,39,0,pair?'drill':null)
  add('c',46,7,0,pair?'build':null)
  add('d',43,22,200,pair?'build':null)
  run(plan)
  assert.deepEqual(calls.filter(x=>x[1]==='harvest').map(x=>x[2].id),['A','B'])
  assert.ok(calls.some(x=>x[1]==='transfer'&&x[2].name==='c'))
  assert.ok(calls.some(x=>x[0]==='d'&&x[1]==='build'))
  ctrl.ticksToDowngrade=99
  Game.creeps.c.pos=new Position(26,30)
  Game.creeps.c.store.energy=40
  run(plan)
  assert.ok(calls.some(x=>x[0]==='c'&&x[1]==='upgradeController'))
  target.lists.spawns=[{}]
  assert.equal(run(plan).phase,'upgrade')
})

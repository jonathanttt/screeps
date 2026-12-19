'use strict'
const vm=require('node:vm'), assert=require('node:assert/strict'),{test}=require('node:test')
const plan=require('../plan.cjs')
const C=require('@screeps/common/lib/constants')
const baseline=require('../../v14/plan.cjs')
const {MOVE,CARRY,WORK,RESOURCE_ENERGY:E}=C
const square=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
class Position{
  constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}
  getRangeTo(o){return square(this,o.pos||o)}
  isNearTo(o){return this.getRangeTo(o)<=1}
  isEqualTo(o){return this.getRangeTo(o)===0}
  inRangeTo(o,r){return this.getRangeTo(o)<=r}
}
const store=(energy,cap)=>({[E]:energy,getCapacity:()=>cap,getFreeCapacity:()=>cap-energy})
const games=new Map()
function modules(seed,v){
  const k=seed+v
  if(!games.has(k))games.set(k,plan.prepare(seed,'open',v).modules)
  return games.get(k)
}
// Evaluate the real adaptive, scale, dock, forecast and economy modules.
// Stub routing, remote intelligence, infrastructure and engine intents.
function loop(seed,v,side,level){
  const bot=modules(seed,v)[side],seen={},Game={time:18001},Memory={creeps:{}}
  const world=vm.createContext({...C,Game,Memory,RoomPosition:Position})
  function load(name){
    if(seen[name])return seen[name]
    const module={exports:{}}
    const code=vm.runInContext('(function(require,module,exports){'+bot[name]+'\n})',world)
    code(load,module,module.exports)
    return seen[name]=module.exports
  }
  const p=load('plan'),name=p.rooms[0],pos=pair=>new Position(...pair,name)
  const position=pos(p.spawn),intent=[]
  const sources=p.coords[0].map(pt=>({energy:1000,pos:pos(pt)}))
  const pile={resourceType:E,amount:1200,pos:sources[0].pos}
  const sp={store:store(100,300),pos:position,owner:{username:'test'},
    spawnCreep(body,n,{memory}){intent.push([body,n,memory.role]);return 0}}
  const ext=Array.from({length:8},(_,id)=>({id,structureType:C.STRUCTURE_EXTENSION,pos:new Position(position.x+2+id,position.y,name),store:store(0,50)}))
  const room={name,controller:{level,pos:pos(p.controllers[0]),progress:8000},
    energyAvailable:700,energyCapacityAvailable:700,
    find(kind){return kind===C.FIND_SOURCES?sources:kind===C.FIND_DROPPED_RESOURCES?[pile]:kind===C.FIND_MY_STRUCTURES?ext:[]}}
  sp.room=room;room.controller.room=room;sources.forEach(s=>s.room=room)
  Game.spawns={Spawn1:sp};Game.rooms={[name]:room};Game.creeps={}
  function add(role,field,slot,n){
    const key=role+field+'-'+slot
    const parts=role==='c'?[...Array(6).fill(CARRY),...Array(6).fill(MOVE)]:[WORK,WORK,WORK,WORK,WORK,CARRY,MOVE,MOVE]
    Game.creeps[key]={name:key,pos:position,room,memory:{role,field,slot,key,out:true},
      ticksToLive:1200,body:parts.map(type=>({type})),store:store(n,role==='c'?300:50),
      getActiveBodyparts:type=>parts.filter(p=>p===type).length,
      pickup:()=>0,drop:()=>0,transfer:()=>0,upgradeController:()=>0}
  }
  for(const i of [0,1]){
    add('m',i,0,40)
    for(let k=0;k<3;k++)add('c',i,k,k?300:0)
  }
  add('u',0,0,0)
  const travel=load('transit')
  travel.go=()=>{}
  seen.infra={run:()=>null}
  seen.scout={needed:()=>false,observe:()=>null}
  seen.roi={dispatch:()=>0}
  seen.relay={stage:()=>null}
  // Force multiple refill requests to test the energy budget cap.
  Memory.infra={need:700}
  let charges=0
  seen.delivery={dispatch:(tr,sp,go,used)=>{used.add(charges++);return {empty:false,amount:50}}}
  load('main').loop()
  return {Memory,Game,load,intent,charges}
}

test('baseline modules exactly match V14b for both route lengths',()=>{
  for(const seed of [906579,269994])
    assert.deepEqual(modules(seed,'v14b'),baseline.prepare(seed,'open','v14b').modules)
})
test('opening remains V14b for each seat until the level changes',()=>{
  for(const seed of [906579,269994])for(const side of [0,1]){
    const ref=loop(seed,'v14b',side,3)
    for(const v of Object.keys(plan.configs)){
      const q=loop(seed,v,side,3)
      assert.equal(q.Memory.eco16,undefined)
      for(const key of ['intent','charges','Memory'])
        assert.equal(JSON.stringify(q[key]),JSON.stringify(ref[key]))
    }
  }
})
test('RCL4+ dry run of both adaptive paths uses all selected parameters',()=>{
  for(const seed of [906579,269994])for(const side of [0,1])for(const v of Object.keys(plan.configs)){
    for(const level of [4,5]){
      const q=loop(seed,v,side,level)
      assert(q.Memory.eco16[0].stock>=1200)
      assert.equal(q.Memory.eco16[1].samples,1)
      const tuning=q.load('economy16')
      const cfg=plan.configs[v]
      assert.deepEqual(JSON.parse(JSON.stringify(tuning.params)),cfg)
      assert.equal(tuning.budget(true,12),cfg.work)
      assert.equal(tuning.budget(false,12),cfg.work-10)
      assert.equal(tuning.budget(true,0),15)
      assert.equal(tuning.vehicleFirst([{ratio:.7}],cfg.floor),true)
      assert.equal(tuning.vehicleFirst([{ratio:.7}],cfg.floor-1),false)
      assert.equal(tuning.vehicleFirst([{ratio:0}],0),true)
      assert.equal(q.charges,cfg.refill)
      assert.equal(q.intent.length,1)
      assert(['u','c'].includes(q.intent[0][2]))
    }
  }
})
test('persistent queue takes precedence over pile pressure at each 100 tick sample',()=>{
  const {goal,params}=loop(906579,'a',0,4).load('economy16')
  const row={samples:100,queue:40,stock:120000,extra:0}
  const f={delivery:22}
  assert.equal(goal(row,f,1200).carry,10+params.local-2)
  assert.equal(row.samples,0)
  Object.assign(row,{samples:100,stock:120000})
  assert.equal(goal(row,f,1200).carry,10+params.local)
  assert.equal(goal(row,f,1200).priority,.32)
})

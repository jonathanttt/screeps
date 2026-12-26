'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const vm = require('node:vm')
const {compile} = require('../build.cjs')
const {install,routes} = require('./policy.cjs')
const home='E11N12',target='E11N13'
const plan={
 seed:987654321, routeRooms:[home,target], rooms:[home,target],
 fieldGates:[[],[],[[home,12,0,target,12,49]],[[home,13,0,target,13,49]]],
 coords:[[],[[8,12],[33,29]]],steps:[0,0,55,32],costs:[0,0,68,38],
 routes:[[],[],[[1,9,12]],[[1,33,28]]],secret:'not-to-be-seen',
}
const base=compile(home).modules
const variant=v=>install({...base},v,'BDF'.includes(v)?{plan}:null)
test('baseline identity, geometry only for BDF, strict adapter hooks',()=>{
  assert.deepEqual(variant('A'),base)
  assert.throws(()=>install({...base},'E',{plan}))
  assert.throws(()=>install({...base},'B',null))
  assert.throws(()=>install({...base,territory:''},'C',null),/hook drift/)
  const geometry=routes(plan)
  assert.equal(geometry.sources[0].x,33)
  assert.deepEqual(geometry.sources[0].gate,[13,0])
  for(const v of 'ABCDEF'){
    const m=variant(v)
    for(const src of Object.values(m))new vm.Script(src)
    assert.equal(m.defense,base.defense)
    assert.equal(m.wartime,base.wartime)
    assert.equal(m.u18remote.includes(JSON.stringify(geometry)),'BDF'.includes(v))
    assert(!JSON.stringify(m).includes('987654321'))
    assert(!JSON.stringify(m).includes('not-to-be-seen'))
    assert.equal(!!m.intercept,'EF'.includes(v))
  }
})
function fixture(v) {
  const modules=variant(v)
  const pos=(x,y)=>({x,y,roomName:target})
  const enemy={id:'red',owner:{username:'Red'},body:[{type:'move',hits:100},{type:'attack',hits:100}],
    pos:pos(23,10),getActiveBodyparts:()=>1}
  const hostiles=[{body:[{type:'work',hits:100}]},{body:[{type:'claim',hits:100}]}]
  const room={name:target,controller:{},find:k=>k===1?hostiles:k===3?[{structureType:'road'}]:k===4?[{structureType:'container'}]:[]}
  const truck={id:'car',my:true,owner:{username:'Blue'},room,pos:pos(10,10),
    memory:{remote:true,v13e:true,role:'rc',target},getActiveBodyparts:()=>1}
  const crew=[truck],info={}
  const out={home,target,rooms:{[target]:info}}
  const Game={rooms:{[target]:room},time:100}
  const Memory={v13e:{outposts:out},v13eStatus:{}}
  const cache={}
  const ctx=vm.createContext({Game,Memory,ATTACK:'attack',MOVE:'move',CARRY:'carry',TOUGH:'tough',WORK:'work',CLAIM:'claim',
    STRUCTURE_ROAD:'road',STRUCTURE_CONTAINER:'container',RESOURCE_ENERGY:'energy',
    FIND_HOSTILE_CREEPS:1,FIND_HOSTILE_POWER_CREEPS:2,FIND_HOSTILE_STRUCTURES:3,FIND_HOSTILE_CONSTRUCTION_SITES:4})
  function load(k) {
    if (!cache[k]) {
      const mod=cache[k]={exports:{}}
      vm.runInContext('(function(module,require){'+modules[k]+'\n})',ctx)(mod,load)
    }
    return cache[k].exports
  }
  function observe(x) {
    Game.time++
    Memory.v13eStatus={}
    enemy.pos=pos(x,10)
    load('intercept').watch({name:home},out,crew)
    return Memory.v13eStatus.intercept
  }
  const inspect=()=>load('territory').inspect(room,'Blue',info,Game.time)
  return {ctx,Memory,Game,room,info,out,truck,crew,hostiles,enemy,observe,inspect,load,pos,modules}
}
test('only the early policy allows peaceful shared labor; foreign leases still block',()=>{
  for(const v of 'ABCDEF'){
    const f=fixture(v)
    assert.equal(f.inspect(),'CDEF'.includes(v))
    f.room.controller.reservation={username:'Red',ticksToEnd:1000}
    assert.equal(f.inspect(),false)
  }
})
test('RCL1 and 300 energy suffice for the trial miner only in early variants',()=>{
  for(const v of 'ABCDEF'){
    const f=fixture(v)
    f.modules.u18remote+='\nmodule.exports.demand=demand'
    const sp={room:{energyCapacityAvailable:300,controller:{level:1}}}
    const order=f.load('u18remote').demand(sp,[],{source:{cost:35,steps:30}},{})
    if('AB'.includes(v))assert.equal(order,undefined)
    else {
      assert.equal(order[0],'rm')
      assert.deepEqual(Array.from(order[1]),['work','work','carry','move'])
    }
  }
})
test('one armed stranger among economic crews is tracked; closer threat evacuates',()=>{
  for(const v of 'EF'){
    const f=fixture(v)
    assert.equal(f.observe(16).state,'clear')
    f.hostiles.push(f.enemy)
    assert.equal(f.observe(16).state,'watch')
    assert(f.inspect())
    assert.equal(f.observe(15).state,'closing')
    assert.equal(f.inspect(),false)
    assert.equal(f.info.blocked,'occupied')
    assert.equal(f.info.retry,f.Game.time+500)
  }
})
test('C and D evacuate immediately; E and F reject ranged or multiple armed units',()=>{
  for(const v of 'CDEF'){
    const f=fixture(v)
    f.hostiles.push(f.enemy)
    if('EF'.includes(v)){
      f.hostiles.push({...f.enemy,id:'red2'})
      assert.equal(f.observe(21).state,'hard')
      f.hostiles.pop()
      f.enemy.body[1].type='ranged_attack'
      assert.equal(f.observe(20).state,'hard')
    }
    assert.equal(f.inspect(),false)
  }
})

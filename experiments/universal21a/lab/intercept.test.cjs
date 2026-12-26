'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const vm = require('node:vm')
const {compile} = require('../build.cjs')
const {install} = require('./intercept.cjs')
const home='E11N12',target='E11N13'
const base=compile(home).modules
const modules=install({...base})
function fixture() {
  const pos=(x,y)=>({x,y,roomName:target})
  const enemy={id:'red',owner:{username:'Red'},body:[{type:'move',hits:100},{type:'attack',hits:100}],
    pos:pos(23,10),getActiveBodyparts:()=>1}
  const hostiles=[enemy]
  const room={name:target,controller:{},find:k=>k===1?hostiles:[]}
  const truck={id:'car',my:true,owner:{username:'Blue'},room,pos:pos(10,10),
    memory:{remote:true,v13e:true,role:'rc',target},getActiveBodyparts:()=>1}
  const crew=[truck]
  const info={}
  const out={home,target,rooms:{[target]:info}}
  const Game={rooms:{[target]:room},time:100}
  const Memory={v13e:{outposts:out},v13eStatus:{}}
  const cache={}
  const ctx=vm.createContext({Game,Memory,ATTACK:'attack',MOVE:'move',CARRY:'carry',TOUGH:'tough',
    RESOURCE_ENERGY:'energy',FIND_HOSTILE_CREEPS:1,FIND_HOSTILE_POWER_CREEPS:2,
    FIND_HOSTILE_STRUCTURES:3,FIND_HOSTILE_CONSTRUCTION_SITES:4})
  function load(k) {
    if (!cache[k]) {
      const mod=cache[k]={exports:{}}
      vm.runInContext('(function(module,require){'+modules[k]+'\n})',ctx)(mod,load)
    }
    return cache[k].exports
  }
  function observe(x,y=10) {
    Game.time++
    Memory.v13eStatus={}
    enemy.pos=pos(x,y)
    load('intercept').watch({name:home},out,crew)
    return Memory.v13eStatus.intercept
  }
  const inspect=()=>load('territory').inspect(room,'Blue',info,Game.time)
  return {ctx,Memory,Game,room,info,out,truck,crew,hostiles,enemy,observe,inspect,load,pos}
}

test('only director/territory are patched; main, defense, wartime, routing and other modules retain their original bytes',()=>{
  assert.deepEqual(Object.keys(base).filter(k=>base[k]!==modules[k]).sort(),['director','territory'])
  for(const code of Object.values(modules)) new vm.Script(code)
  assert.throws(()=>install(modules),/duplicate/)
  assert.throws(()=>install({...base,territory:''}),/hook mismatch/)
})

test('far still and receding strangers leave the existing route open',()=>{
  const f=fixture()
  assert.equal(f.observe(17).closing,null)
  assert.equal(f.inspect(),true)
  const s=f.observe(17)
  assert.equal(s.state,'watch')
  assert.equal(s.closing,0)
  assert.equal(s.range,7)
  assert.equal(f.inspect(),true)
  assert.equal(f.observe(18).state,'away')
  assert.equal(f.inspect(),true)
  assert.equal(f.load('intercept').allow({name:home}),false)
})

test('an approaching attacker triggers the existing 500 tick lockout, which a later retreat cannot cancel',()=>{
  const f=fixture()
  f.observe(16)
  const s=f.observe(15)
  assert.equal(s.state,'closing')
  assert.equal(s.closing,1)
  assert.equal(f.inspect(),false)
  assert.equal(f.info.blocked,'occupied')
  assert.equal(f.info.retry,f.Game.time+500)
  f.hostiles.length=0
  assert.equal(f.observe(16).state,'clear')
  assert.equal(f.inspect(),false)
})

test('near and fatigued units use a hard margin even on first sight; enemy fatigue delays long-range interception',()=>{
  const near=fixture()
  near.truck.memory.role='rm'
  assert.equal(near.observe(13).state,'near')
  assert.equal(near.inspect(),false)
  const stuck=fixture()
  stuck.truck.fatigue=8
  assert.equal(stuck.observe(16).state,'near')
  assert.equal(stuck.inspect(),false)
  const tired=fixture()
  tired.enemy.fatigue=10
  tired.observe(16)
  assert.equal(tired.observe(15).withdraw,false)
  assert.equal(tired.inspect(),true)
})

test('a moving threat can reach the corridor before a truck even without immediate melee range',()=>{
  const f=fixture()
  f.info.source={post:[20,10]}
  f.truck.store={energy:0,getFreeCapacity:()=>50}
  f.ctx.RoomPosition=class {constructor(x,y){Object.assign(this,{x,y})}}
  f.ctx.PathFinder={search:()=>({path:[11,12,13,14].map(x=>f.pos(x,10))})}
  f.observe(19,11)
  const s=f.observe(18,11)
  assert.equal(s.range,8)
  assert.equal(s.ahead,4)
  assert.equal(s.state,'route')
  assert.equal(f.inspect(),false)
})

test('target movement alone does not prove enemy pursuit, nor do discontinuous observations',()=>{
  const f=fixture()
  f.observe(18)
  f.truck.pos=f.pos(11,10)
  const s=f.observe(18)
  assert.equal(s.closing,1)
  assert.equal(s.state,'watch')
  f.Game.time+=2
  assert.equal(f.observe(16).closing,null)
  f.enemy.id='new'
  assert.equal(f.observe(15).closing,null)
  f.hostiles.length=0
  assert.equal(f.observe(15).state,'clear')
  f.hostiles.push(f.enemy)
  assert.equal(f.observe(15).closing,null)
})

test('ranged, boosted, NPC, unidentified, multiple or unscreened threats remain blocked; foreign control is never waived',()=>{
  for(const change of [
    f=>f.enemy.body.push({type:'ranged_attack',hits:100}),
    f=>f.enemy.body[1].boost='UH',
    f=>f.enemy.owner.username='Invader',
    f=>f.enemy.owner.username='Source Keeper',
    f=>delete f.enemy.owner,
    f=>f.hostiles.push({...f.enemy,id:'second'}),
    f=>f.crew.length=0,
    f=>f.room.controller.reservation={username:'Red',ticksToEnd:500},
    f=>f.room.controller.owner={username:'Red'},
    f=>f.room.find=k=>k===2?[{}]:f.hostiles
  ]) {
    const f=fixture()
    change(f)
    assert.equal(f.observe(40).state,'hard')
    assert.equal(f.inspect(),false)
  }
})

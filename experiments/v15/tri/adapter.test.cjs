'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {createHash}=require('node:crypto')
const {prepare}=require('./adapter.cjs')
const old=require(process.env.TRI_BASE||'../../../../tri-base/experiments/economy/tri/empire/world.cjs')
const single=prepare('single'),expand=prepare('expand')
const parse=s=>JSON.parse(s.slice('module.exports='.length))
const hash=s=>createHash('sha256').update(s).digest('hex')

test('frozen enemies and shared terrain, only expansion bit changes the V15 modules',()=>{
  const original=old.prepare(11989)
  for(const g of [single,expand]){
    assert.deepEqual(g.world,original.world)
    assert.deepEqual(g.players.map(p=>p.order[0]),[0,8,2])
    for(const i of [0,2]){
      assert.deepEqual(g.modules[i],original.modules[i])
      assert.deepEqual(g.players[i],original.players[i])
      assert.equal(hash(g.modules[i].campaign),'335f03cfc13b0999be1c7a84fecb3ecbf7b5b55f6012d685cfabf2fc726b174b')
    }
    for(const src of Object.values(g.modules[1]))new Function('module','require','exports',src)
  }
  const {cityPlan:a,...left}=single.modules[1],{cityPlan:b,...right}=expand.modules[1]
  assert.deepEqual(left,right)
  assert.equal(parse(a).expand,false)
  assert.deepEqual({...parse(a),expand:true},parse(b))
  assert.throws(()=>prepare('unknown'))
})
test('V15 keeps its original logistics and its primary field indices',()=>{
  const g=require('../../v14/plan.cjs').prepare(11989,'open','v14b')
  const original=g.modules[1],p=g.players[1],b=expand.modules[1]
  require('../evac/install.cjs').install(original,p)
  require('../budget/install.cjs').install(original,p)
  for(const [key,src] of Object.entries(original))
    if(!['adaptive','evac'].includes(key))assert.equal(b[key],src,key)
  const econ=parse(b.plan),plan=parse(b.cityPlan)
  assert.deepEqual(econ.rooms,['W1N1','W1N2'])
  assert.equal(plan.order[plan.primary],5)
  assert.equal(plan.rooms[plan.primary],econ.rooms[1])
  assert.equal(econ.routes.length,5)
  assert.equal(plan.fieldGates.length,15)
  assert(!Object.values(b).some(src=>/\.(?:attack|attackController|rangedAttack)\s*\(/.test(src)))
})

function fixture(variant='expand'){
  const bot=(variant==='expand'?expand:single).modules[1],P=parse(bot.cityPlan)
  const Memory={},Game={time:100,gcl:{level:2},creeps:{},rooms:{}}
  const traces=[]
  const libs={cityPlan:P,cityTransit:{go:(c,pos,range,route)=>traces.push([c.name,pos.roomName,range,route])}}
  const symbols={Game,Memory,WORK:'work',MOVE:'move',CARRY:'carry',CLAIM:'claim',
    ATTACK:'attack',RANGED_ATTACK:'ranged_attack',RESOURCE_ENERGY:'energy',FIND_HOSTILE_CREEPS:'hostiles',
    FIND_MY_SPAWNS:'spawns',FIND_MY_CONSTRUCTION_SITES:'sites',FIND_SOURCES:'sources',
    STRUCTURE_SPAWN:'spawn',OK:0,RoomPosition:class{
      constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}
    }}
  function load(key){
    if(libs[key])return libs[key]
    const mod={exports:{}}
    new Function('module','exports','require',...Object.keys(symbols),bot[key])(mod,mod.exports,load,...Object.values(symbols))
    return libs[key]=mod.exports
  }
  function see(j,opts={}){
    const name=P.rooms[j],pos={x:P.controllers[j][0],y:P.controllers[j][1],roomName:name}
    const coords=expand.world.coords[P.order[j]],sources=coords.map(([x,y])=>({pos:{x,y,roomName:name},energy:1500}))
    const objects={hostiles:[],sources,spawns:[],sites:[]}
    return Game.rooms[name]={name,controller:{pos,level:1,...opts},objects,
      find:k=>objects[k],createConstructionSite:(x,y,structureType,name)=>{
        objects.sites.push({pos:{x,y},structureType,name})
        return 0
      }}
  }
  const sp={room:see(0,{owner:{username:'East'},my:true,level:3}),owner:{username:'East'}}
  sp.room.energyCapacityAvailable=700
  sp.pos=sp.room.controller.pos
  function put(o,room=sp.room){
    return Game.creeps[o.name]={name:o.name,memory:{...o.memory},room,ticksToLive:500,
      pos:{inRangeTo:()=>true,isNearTo:()=>true}}
  }
  const city=load('city')
  const run=(n=20)=>city.run(sp,Array(n).fill({}))
  return {sp,P,Memory,Game,city,run,put,see,traces,load}
}
test('single, GCL 1, or an understaffed home cannot order a new city',()=>{
  assert.equal(fixture('single').run(),undefined)
  const f=fixture()
  f.Game.gcl.level=1
  assert.equal(f.run(),undefined)
  f.Game.gcl.level=2
  assert.equal(f.run(12),undefined)
})
test('a real sighting and sufficient capacity are required before a CLAIM order',()=>{
  const {Game,Memory,run,sp,P,see,put,traces}=fixture()
  const s=run(),j=s.memory.j
  assert.deepEqual(s.body,['move'])
  assert.equal(s.memory.role,'surveyor')
  assert.equal(P.order[j],7)
  assert.notEqual(j,P.primary)
  const observer=put(s)
  assert.equal(run(),undefined)
  assert.equal(traces.at(-1)[1],P.rooms[j])
  Game.time++
  const room=observer.room=see(j)
  sp.room.energyCapacityAvailable=600
  assert.equal(run(),undefined)
  sp.room.energyCapacityAvailable=650
  const claim=run()
  assert.deepEqual(claim.body,['claim','move'])
  assert.equal(claim.memory.role,'envoy')
  assert.equal(claim.memory.j,Memory.campaign.goal)
  const envoy=put(claim,room)
  let attempts=0
  envoy.claimController=c=>{assert.equal(c,room.controller);attempts++}
  run()
  assert.equal(attempts,1)
  room.controller.reservation={username:'West'}
  run()
  assert.notEqual(Memory.campaign.goal,j)
  assert.equal(attempts,1)
  assert.equal(traces.at(-1)[1],P.rooms[0])
})
test('an armed destination is rejected, an unseen or stale one gets no envoy',()=>{
  const {P,Game,Memory,run,see}=fixture()
  const j=run().memory.j
  const room=see(j)
  delete Game.rooms[room.name]
  assert.equal(run().memory.role,'surveyor')
  Game.rooms[room.name]=room
  assert.equal(run().memory.role,'envoy')
  delete Game.rooms[room.name]
  Game.time+=151
  assert.equal(run().memory.role,'surveyor')
  room.objects.hostiles.push({getActiveBodyparts:type=>Number(type==='attack')})
  Game.rooms[room.name]=room
  run()
  assert.notEqual(Memory.campaign.goal,j)
  assert.notEqual(Memory.campaign.goal,P.primary)
})
test('both variants share the armed-threat cooldown in the original mining room',()=>{
  for(const mode of ['single','expand']){
    const {city,P,Game,see,sp,load,Memory}=fixture(mode)
    const front=see(P.primary)
    front.objects.hostiles.push({getActiveBodyparts:part=>Number(part==='ranged_attack')})
    load('evac').begin(sp)
    assert.equal(Memory.alert15,true)
    delete Game.rooms[front.name]
    Game.time+=199
    assert(city.alarm())
    Game.time++
    assert(!city.alarm())
  }
})
test('a claimed city builds its own site and starts local production only when funded',()=>{
  const {run,see,put,Memory,P}=fixture()
  const j=run().memory.j,room=see(j,{my:true,owner:{username:'East'}})
  const req=run()
  assert.equal(Memory.campaign.city,j)
  assert.equal(Memory.campaign.goal,null)
  assert.equal(req.memory.role,'settler')
  assert.equal(req.memory.infra,true)
  const site=room.objects.sites[0]
  assert.equal(site.structureType,'spawn')
  assert.equal(P.terrain[j][site.pos.x+50*site.pos.y],'0')
  const c=put(req,room)
  c.store={energy:100,getFreeCapacity:()=>0}
  const calls=[]
  c.upgradeController=()=>calls.push('upgrade')
  c.build=()=>calls.push('build')
  run()
  room.controller.level=2
  room.controller.ticksToDowngrade=4000
  run()
  assert.deepEqual(calls,['upgrade','build'])
  const born=[]
  room.objects.sites=[]
  room.objects.spawns.push({spawnCreep:(...a)=>born.push(a),store:{getFreeCapacity:()=>0}})
  room.energyAvailable=299
  run()
  assert.equal(born.length,0)
  room.energyAvailable=300
  assert.equal(run(),undefined)
  assert.equal(born.length,1)
  assert.equal(born[0][2].memory.role,'settler')
  assert.equal(born[0][2].memory.j,j)
})

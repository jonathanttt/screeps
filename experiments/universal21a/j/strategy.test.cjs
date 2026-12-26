'use strict'
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm')
const J=require('./match.cjs'),I=require('../i/match.cjs')
const source=require('node:fs').readFileSync(require.resolve('./policy.cjs'),'utf8')
function fixture(){
  const Game={time:6400},Memory={v21i:{}}
  const ctx=vm.createContext({Game,Memory,module:{exports:{}},WORK:'work',CARRY:'carry',MOVE:'move',ATTACK:'attack'})
  vm.runInContext(source,ctx)
  const policy=ctx.module.exports
  const room={name:'W1N3',energyCapacityAvailable:700,controller:{pos:{x:20,y:20},level:3}}
  const before={ok:true,paths:{sources:[[12,12],[25,29]],costs:[13,9,0,0,15]},decision:{remote:'open'},
    remote:{target:'W1N2',fleetD:[{id:'a',miners:1,cycle:120,work:3}]}}
  const crew=[]
  function add(role,field,parts,ttl=1000){
    const unit={room,ticksToLive:ttl,spawning:false,memory:{role,field,v13e:true,slot:0,
      ...(role==='rc'?{line:'a',target:'W1N2',remote:true}:{})},
      getActiveBodyparts:p=>parts[p]||0}
    crew.push(unit)
    return unit
  }
  const miner=add('m',0,{work:5}),truck=add('c',0,{carry:6})
  add('m',1,{work:5})
  add('c',1,{carry:6})
  const run=(ticks=800)=>Memory.v21i.j=policy.begin({room},crew,before,'W1N2',true,{until:Game.time+ticks})
  return {run,policy,room,crew,add,truck,miner,before}
}
test('J preserves the three I4 maps, rivals, seats, F-E timer and safety gates',()=>{
  for(const [i,seed] of J.seeds.entries()){
    const r=J.match(seed,i,'J'),k=r.candidate,base=I.match(seed,i,'I4')
    assert.deepEqual(r.world.terrain,base.world.terrain)
    assert.deepEqual(r.players.map(p=>p.spawn),base.players.map(p=>p.spawn))
    assert.deepEqual(r.targets,base.targets)
    assert.deepEqual(r.modules[k].main,base.modules[k].main)
    for(const j of [0,1,2])if(j!==k)assert.deepEqual(r.modules[j],base.modules[j])
    assert.notEqual(r.players[k].hash,base.players[k].hash)
    for(const src of Object.values(r.modules[k]))new vm.Script(src)
    for(const p of ['', 'he_']){
      const u=r.modules[k][p+'u18remote']
      assert(u.indexOf('if(open && target && !info?.alarm')<u.indexOf("const next=j.due==='rc'"))
      assert.match(u,/if\(j.floor\)return/)
      assert.match(r.modules[k][p+'u16scale'],/jControl/)
      assert.match(r.modules[k][p+'u18adaptive'],/j.hold/)
    }
  }
  assert.throws(()=>J.match(J.seeds[0],0,'I4'))
})
test('capped home work, per-field projection, miner renewal before death and no duplicate',()=>{
  const {run,policy,crew,miner,add}=fixture()
  assert.equal(run().work,10)
  miner.ticksToLive=72
  add('m',1,{work:5})
  const j=run()
  assert(j.floor)
  assert.equal(j.work,10)
  assert.equal(j.field,0)
  assert.equal(j.eta,72)
  assert.equal(j.reserve,650)
  assert.equal(policy.military(j,'escort'),'succession')
  const order=policy.local(crew)
  assert.equal(order.memory.role,'m')
  assert.equal(order.memory.field,0)
  assert.equal(order.memory.slot,1)
  assert.equal(order.body.filter(x=>x==='work').length,5)
  add('m',0,{work:5}).spawning=true
  assert.equal(run().floor,false)
})
test('local carrier replacement wins over remote carrier; preserve recovery bootstrap',()=>{
  const {run,truck,add,policy,crew}=fixture()
  truck.ticksToLive=55
  add('rc',null,{carry:7},65)
  const j=run()
  assert.equal(j.due,'c')
  assert.equal(j.reserve,600)
  assert.equal(policy.local(crew).body.length,12)
  assert.equal(policy.local(crew.filter(c=>c.memory.role!=='m')),undefined)
  assert.equal(policy.military(j,'raid'),'succession')
})
test('no forced floor below 650, no stale budget for a closed route',()=>{
  const {run,miner,room,add,before}=fixture()
  miner.ticksToLive=20
  room.energyCapacityAvailable=600
  assert.equal(run().reserve,0)
  miner.ticksToLive=500
  room.energyCapacityAvailable=700
  add('rc',null,{carry:7},60)
  before.decision.remote='recall'
  assert.equal(run().reserve,0)
})
test('remote replacement quotes cost only for profitable unmet demand',()=>{
  const {run,add}=fixture()
  const car=add('rc',null,{carry:7},130)
  assert.equal(run().due,null)
  car.ticksToLive=112
  const j=run()
  assert.equal(j.due,'rc')
  assert.equal(j.eta,112)
  assert.equal(j.reserve,700)
  add('rc',null,{carry:7})
  assert.equal(run().due,'rc')
  add('rc',null,{carry:4})
  assert.equal(run().reserve,0)
})
test('escort bid discounts travel and hostile expiry, never repays twice for one fighter',()=>{
  const {run,policy,add}=fixture()
  add('rc',null,{carry:7})
  add('rc',null,{carry:7})
  assert.equal(policy.military(run(100),'escort'),'escort-roi')
  const j=run(800)
  assert.equal(j.guardGain,1050)
  assert.equal(policy.military(j,'escort'),undefined)
  assert.equal(j.reason,'escort')
  add('fighter',null,{attack:3}).memory.v21i='raid'
  assert.equal(policy.military(run(800),'escort'),'escort-roi')
})

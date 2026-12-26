'use strict'
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm')
const K=require('./match.cjs'),J=require('../j/match.cjs')
const source=require('node:fs').readFileSync(require.resolve('./policy.cjs'),'utf8')
function fixture(){
  const Game={time:6400},Memory={v21i:{k:{}}}
  const ctx=vm.createContext({Game,Memory,module:{exports:{}},CARRY:'carry',MOVE:'move',WORK:'work',ATTACK:'attack'})
  vm.runInContext(source,ctx)
  const k=ctx.module.exports
  const room={name:'W1N3',energyCapacityAvailable:700,controller:{pos:{x:20,y:20},level:3}}
  const before={ok:true,paths:{sources:[[12,12],[25,29]],costs:[13,9,0,0,15]},decision:{remote:'open'},
    remote:{target:'W1N2',fleetD:[{id:'a',miners:1,cycle:120,work:3}]}}
  const crew=[]
  function add(role,parts,ttl=1000){
    const unit={room,ticksToLive:ttl,spawning:false,memory:{role,field:0,v13e:true,slot:0,
      remote:role==='rc'||role==='rm',line:'a',target:'W1N2'},
      getActiveBodyparts:p=>parts[p]||0}
    crew.push(unit)
    return unit
  }
  const threat={power:3,hp:600,until:7600,tick:6400}
  function run(j={},danger=threat){
    j.guardCost=520
    return k.invest(j,{room},crew,before,'W1N2',!!danger,danger)
  }
  return {run,k,add,before,threat,trace:Memory.v21i.k}
}

test('K preserves J maps, rivals, seats and protected dispatch checks',()=>{
  for(const [i,seed] of K.seeds.entries()){
    const r=K.match(seed,i,'K'),k=r.candidate,base=J.match(seed,i,'J')
    assert.deepEqual(r.world.terrain,base.world.terrain)
    assert.deepEqual(r.players.map(p=>p.spawn),base.players.map(p=>p.spawn))
    assert.deepEqual(r.targets,base.targets)
    assert.deepEqual(r.modules[k].main,base.modules[k].main)
    for(const j of [0,1,2])if(j!==k)assert.deepEqual(r.modules[j],base.modules[j])
    assert.notEqual(r.players[k].hash,base.players[k].hash)
    for(const src of Object.values(r.modules[k]))new vm.Script(src)
    for(const p of ['', 'he_']){
      const u=r.modules[k][p+'u18remote']
      assert.match(u,/kControl.*choose/)
      assert.match(u,/if\(open && target && !info\?\.alarm/)
      assert.match(u,/if\(j.floor\)return/)
    }
  }
  assert.throws(()=>K.match(K.seeds[0],0,'J'))
})

test('zero current flow can justify a new escort, short hostile tenure cannot',()=>{
  const {run,before,threat}=fixture()
  before.decision.remote='hold'
  before.remote.fleetD[0].work=0
  before.remote.fleetD[0].miners=0
  const j={},a=run(j)
  assert(a.paused&&a.reopenGain>520)
  assert.equal(a.reopenGain,j.guardGain)
  const b=run(j,{...threat,until:6500})
  assert(b.reopenGain<0)
  assert.equal(j.guardGain,0)
})

test('risk falls with local advantage and recent observations; do not pay twice for coverage',()=>{
  const {run,add,threat}=fixture()
  const j={}
  const base=run(j).success
  assert(base>run(j,{...threat,hp:1200,power:6}).success)
  assert(base>run(j,{...threat,tick:6300}).success)
  add('escort',{attack:4}).memory.v21i='escort'
  assert(run(j).reopenGain>520)
  assert.equal(j.guardGain,0)
})

test('remote overlap and low availability disqualify a weak advance bid',()=>{
  const {run,add}=fixture()
  add('rc',{carry:7},55)
  const bid=()=>({due:'rc',line:'a',eta:55,reserve:700})
  const j=bid()
  assert(run(j,null).renewGain>0)
  assert.equal(j.due,'rc')
  add('rc',{carry:7})
  add('rc',{carry:3})
  assert(run(j,null).renewGain<0)
  assert.deepEqual([j.reason,j.reserve,j.due],['free',0,null])
})

test('a genuinely underpowered field retains its miner succession budget',()=>{
  const {run,add}=fixture()
  add('m',{work:5},45)
  const j={due:'m',field:0,eta:45,reserve:650,floor:true}
  assert(run(j).renewGain>0)
  assert(j.floor)
  add('m',{work:5})
  assert(run(j).renewGain<0)
  assert.equal(j.floor,false)
})

test('route cost influences the actual destination, defers unprofitable moves and respects holds',()=>{
  const {k,trace}=fixture()
  const current={name:'A',score:2500,steps:40,rate:1,net:1400,stalled:true,age:0}
  const alternative={...current,name:'B',score:3000}
  const original=(rows,prior,now,since,open,recall)=>({target:recall?null:prior,switched:false})
  const choose=(units,open=true,recall=false)=>k.choose(original,[current,alternative],'A',6500,5600,open,recall,units)
  const c={memory:{target:'A',role:'rc'},ticksToLive:20}
  assert.equal(choose([]).target,'B')
  const cost=trace.switchCost
  assert.equal(trace.reroute,'switch')
  assert.equal(choose([c,c,c]).target,'A')
  assert(trace.switchCost>cost)
  assert.equal(trace.reroute,'defer')
  assert.equal(choose([],false).target,'A')
  assert.equal(choose([],false,true).target,null)
})

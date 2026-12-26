'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const Lean=require('./lean.cjs'),Plus=require('./challenger.cjs')
function fixture(){
  const init=Lean.match(Lean.seeds[0],0,'Lean')
  const Game={time:1250}
  const Memory={v21i:{j:{}},v13eStatus:{decision:{mode:'expand'}},v13e:{since:1,infra:{}}}
  const ctx=vm.createContext({Game,Memory,module:{exports:{}},WORK:'w',CARRY:'c',MOVE:'m',BODYPART_COST:{w:100,c:50,m:50}})
  vm.runInContext(init.modules[init.candidate].leanBank,ctx)
  const sp={room:{energyAvailable:184,energyCapacityAvailable:650,controller:{level:3}}}
  return {sp,Game,Memory,bank:ctx.module.exports}
}

test('Lean preserves Kplus worlds, rival code and transition, with the same funding hooks in both phases',()=>{
  for(const [i,seed] of Lean.seeds.entries()){
    const a=Lean.match(seed,i,'Lean'),b=Plus.match(seed,i,'Kplus')
    const k=a.candidate,m=a.modules[k]
    assert.deepEqual(a.world,b.world)
    assert.deepEqual(a.players.map(p=>p.spawn),b.players.map(p=>p.spawn))
    for(const id of [0,1,2])if(id!==k)assert.deepEqual(a.modules[id],b.modules[id])
    assert.equal(m.main,b.modules[k].main)
    assert.equal(m.kControl,b.modules[k].kControl)
    for(const text of Object.values(m))new vm.Script(text)
    for(const p of ['','he_']){
      assert.match(m[p+'u18remote'],/leanBank.*body\(body\)/)
      assert.match(m[p+'u18adaptive'],/leanBank.*request\(sp,cost\)/)
      assert.match(m[p+'u16scale'],/leanBank.*miner\(team,cap\)/)
    }
  }
})

test('idle bank retains a passive-income opportunity, but covers the largest actual need',()=>{
  const {sp,Game,bank}=fixture()
  assert.equal(bank.target(sp),0)
  assert(!bank.allowUnload(sp))
  bank.body(['w','w','c','m'])
  bank.bid(390)
  assert.equal(bank.request(sp,350),206)
  assert(bank.allowUnload(sp))
  Game.time++
  assert(bank.allowUnload(sp))
  assert.equal(bank.request(sp,0),0)
  assert(!bank.allowUnload(sp))
  sp.room.energyAvailable=45
  assert.equal(bank.target(sp),165)
})

test('spendable reserves, construction withdrawals and emergency recovery keep precedence',()=>{
  const {sp,Memory,Game,bank}=fixture()
  Memory.v21i.j={due:'rc',reserve:600}
  assert.equal(bank.request(sp,0),416)
  Memory.v21i.j={due:'m',reserve:650}
  assert.equal(bank.request(sp,300),116)
  Game.time++
  Memory.v21i.j={}
  Memory.v13e.infra.need=205
  assert.equal(bank.request(sp,0),205)
  Memory.v13eStatus.decision.mode='rebuild'
  assert.equal(bank.request(sp,0),466)
  Memory.v13eStatus.decision.mode='expand'
  sp.room.controller.level=1
  assert.equal(bank.request(sp,0),466)
})

test('replace a retiring cohort with a senior miner, fill a surviving post only to five WORK',()=>{
  const {bank}=fixture()
  const worker=(n,ttl)=>({ticksToLive:ttl,getActiveBodyparts:p=>p==='w'?n:0})
  const work=(crew,cap)=>bank.miner(crew,cap).filter(p=>p==='w').length
  assert.equal(work([worker(3,100)],650),5)
  assert.equal(work([worker(3,800)],650),2)
  assert.equal(work([worker(3,800),worker(2,80)],650),2)
  assert.equal(work([],400),3)
  assert.equal(work([],550),4)
  assert.equal(bank.miner([],650).length,8)
})

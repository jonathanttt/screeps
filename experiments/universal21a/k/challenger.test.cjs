'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const plus=require('./challenger.cjs'),K=require('./match.cjs')

test('Kplus preserves maps, seats, opening timer, K telemetry and opponents',()=>{
  for(const [i,s] of plus.seeds.entries()){
    const a=plus.match(s,i,'Kplus'),b=K.match(s,i,'K'),k=a.candidate
    assert.deepEqual(a.world.terrain,b.world.terrain)
    assert.deepEqual(a.targets,b.targets)
    assert.deepEqual(a.players.map(p=>p.spawn),b.players.map(p=>p.spawn))
    for(const j of [0,1,2])if(j!==k)assert.deepEqual(a.modules[j],b.modules[j])
    const m=a.modules[k]
    for(const n of ['main','kControl','jControl','iCampaign'])assert.equal(m[n],b.modules[k][n])
    assert.notEqual(a.players[k].hash,b.players[k].hash)
    for(const c of Object.values(m))new vm.Script(c)
    for(const p of ['','he_']){
      assert.match(m[p+'u18adaptive'],/m\.pos\.isNearTo\(f\.bay\)/)
      assert.match(m[p+'infra'],/state\.breached/)
      assert.match(m[p+'u18remote'],/kPlus.*remoteBid/)
      assert.match(m[p+'u16scale'],/kPlus.*invest/)
    }
  }
})

test('persistent stock increases local demand only at a reachable bay',()=>{
  const {modules,candidate}=plus.match(plus.seeds[0],0,'Kplus')
  const ctx=vm.createContext({exports:{},FIND_DROPPED_RESOURCES:12,RESOURCE_ENERGY:'energy'})
  vm.runInContext(modules[candidate].kPlus,ctx)
  const field={bay:{},delivery:20}
  const quote=(amount,near=true)=>ctx.exports.invest(field,{find:()=>[{
    amount,pos:{isNearTo:x=>near&&x===field.bay},resourceType:'energy'
  }]})
  assert.equal(quote(0),10)
  assert.equal(quote(150),12)
  assert.equal(quote(300),14)
  assert.equal(quote(300,false),10)
})

test('another remote truck needs durable throughput or a full load on the ground',()=>{
  const l={cycle:180,work:3,capacity:850,ground:0}
  assert.equal(plus.remoteBid(l,6),false)
  assert.equal(plus.remoteBid({...l,capacity:600},6),true)
  assert.equal(plus.remoteBid({...l,ground:310},6),true)
})

test('home team budgeting stays live in reserve and scales down upgrader demand',()=>{
  const {modules,candidate}=plus.match(plus.seeds[0],0,'Kplus')
  for(const p of ['','he_']){
    const m=modules[candidate],Memory={v13eStatus:{decision:{mode:'reserve',metrics:{home:14,inbound:0}}}}
    const ctx=vm.createContext({exports:{},module:{},Memory,WORK:'w',CARRY:'c',MOVE:'m',Game:{time:2500},
      BODYPART_COST:{w:100,c:50,m:50},require:k=>k==='kPlus'?{invest:()=>9}:{fund:()=>true}})
    vm.runInContext(m[p+'u16scale']+'\nmodule.exports.budget=homeBudget',ctx)
    const fields=[0,1].map(i=>({i,posts:[1,2],weight:10,delivery:20}))
    const crew=fields.flatMap(f=>['m','c','u'].map(role=>({
      ticksToLive:800,memory:{role,slot:f.i,field:f.i},
      body:Array(role==='m'?5:role==='c'?9:7).fill({type:role==='c'?'c':'w',hits:100})
    })))
    const args={sp:{room:{energyCapacityAvailable:650,controller:{level:4}}},fields,crew,P:{costs:[10,10,0,0,20]},seatCount:12}
    assert(ctx.module.exports.budget(args).idle)
    assert.equal(Memory.v13eStatus.homeBudget.target,14)
    Memory.v13eStatus.decision.metrics.inbound=12
    assert.equal(Memory.v13eStatus.homeBudget.target,14)
    const next=ctx.module.exports.budget(args)
    assert(['w','u'].includes(next.memory.role))
    assert.equal(Memory.v13eStatus.homeBudget.target,22)
  }
})

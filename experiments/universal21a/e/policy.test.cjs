'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {install}=require('./policy.cjs')
const {match}=require('../d/match.cjs')
const scenario=match(717435,0,'D')
const d=scenario.modules[scenario.candidate]
const e=install({...d})
function fixture(cap=550){
  const Memory={v13eStatus:{decision:{mode:'expand',workCap:20}}}
  const vars={module:{},require:()=>({}),Game:{time:123},Memory,WORK:'work',CARRY:'carry',MOVE:'move',
    BODYPART_COST:{work:100,carry:50,move:50}}
  const run=new Function(...Object.keys(vars),e.u16scale+'\nreturn homeBudget')(...Object.values(vars))
  const lines=[0,1].map(i=>({i,weight:15,delivery:20,posts:[1,2,3]}))
  const input={crew:[],sp:{room:{energyCapacityAvailable:cap,controller:{level:2}}},fields:lines,P:{costs:[10,10,0,0,15]},seatCount:12}
  function add(role,field,count,slot=0,ticksToLive=500){
    const c={memory:{role,field,slot},body:Array.from({length:count},()=>({type:role==='c'?'carry':'work',hits:100})),ticksToLive}
    input.crew.push(c)
    return c
  }
  function miners(){for(const i of [0,1]){add('m',i,3);add('m',i,3,1)}}
  return {go:()=>run(input),input,add,miners,status:Memory.v13eStatus}
}
test('E leaves remote logic and dependencies as compiled by D',()=>{
  assert.deepEqual(Object.keys(e).filter(k=>e[k]!==d[k]).sort(),['u16scale','u18adaptive'])
  assert.equal(e.u18remote,d.u18remote)
  assert.doesNotMatch(e.u16scale,/717435|506978|673934|V10/)
  assert.doesNotMatch(e.u18adaptive,/\|\| m.getActiveBodyparts\(WORK\) >= 4/)
  assert.throws(()=>install({...e}))
})
test('The director retains control outside ordinary expansion and economy',()=>{
  const {go,input,status}=fixture(350)
  assert.equal(go(),undefined)
  input.sp.room.energyCapacityAvailable=550
  input.sp.room.controller.level=4
  assert.equal(go(),undefined)
  input.sp.room.controller.level=3
  for(const mode of ['emergency','recover','rebuild','reserve','sprint']){
    status.decision.mode=mode
    assert.equal(go(),undefined)
  }
})
test('Plan affordable bodies for each extension tier and count growing units only once',()=>{
  for(let cap=400;cap<=800;cap+=50){
    const {go,input,status}=fixture(cap)
    let order
    for(let i=0;i<40;i++){
      order=go()
      if(order.idle)break
      assert(status.homeBudget.cost<=cap)
      assert(order.body.includes('carry')&&order.body.includes('move'))
      input.crew.push({spawning:true,memory:order.memory,body:order.body.map(type=>({type,hits:100}))})
    }
    assert(order.idle)
    assert(status.homeBudget.work>=status.homeBudget.target)
    assert(status.homeBudget.carry>=status.homeBudget.goal)
    assert(status.homeBudget.carry<=status.homeBudget.goal+2)
  }
})
test('A critical line gets a truck before a discretionary builder, then funds WORK',()=>{
  const {go,miners,add,input,status}=fixture()
  miners()
  add('c',0,5)
  add('c',1,7)
  input.order={body:['work','carry','move'],memory:{role:'b'}}
  let x=go()
  assert.equal(x.memory.role,'c')
  assert.equal(x.memory.field,0)
  add('c',0,5,1)
  assert.equal(go().memory.role,'u')
  for(let i=0;i<3;i++)add('u',0,4,i)
  assert.equal(go(),input.order)
  assert.equal(status.homeBudget.work,12)
  input.order=null
  x=go()
  assert.equal(x.memory.role,'c')
  assert.equal(x.memory.field,1)
  assert.equal(x.body.filter(p=>p==='carry').length,3)
})
test('Fleet budget prevents duplicating a truck reassigned across home lines',()=>{
  const {go,miners,add,status}=fixture()
  miners()
  add('c',0,5)
  for(let i=0;i<3;i++)add('c',1,5,i)
  assert.equal(go().memory.role,'u')
  assert.equal(status.homeBudget.carry,status.homeBudget.goal)
})
test('Forecasts exclude damaged WORK and workers retiring before replacements arrive',()=>{
  const {go,miners,add,status}=fixture()
  miners()
  for(const i of [0,1])add('c',i,10)
  for(let i=0;i<4;i++)add('u',0,4,i)
  add('u',0,4,4,20)
  add('u',0,4,5).body[0].hits=0
  const x=go()
  assert.equal(status.homeBudget.work,19)
  assert.equal(x.memory.role,'u')
  assert.equal(x.memory.slot,4)
})

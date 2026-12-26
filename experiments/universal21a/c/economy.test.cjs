'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {observeLine,valueLine,selectLine,install}=require('./economy.cjs')
const {estimate}=require('../src/territory.js')
Object.assign(global,{FIND_SOURCES:1,FIND_HOSTILE_CREEPS:2,EVENT_HARVEST:5,WORK:'work'})
function field(){
  return {find:k=>k===FIND_SOURCES?[{id:'ore',energy:900,energyCapacity:1500}]:
    [{id:'rival',getActiveBodyparts:()=>2,pos:{isNearTo:()=>true}}],
    getEventLog:()=>[
      {event:5,objectId:'rival',data:{targetId:'ore',amount:4}},
      {event:5,objectId:'rival',data:{targetId:'mineral',amount:6}},
      {event:5,objectId:'own',data:{targetId:'ore',amount:90}}
    ]}
}
const line=()=>({seen:500,source:{cost:30,steps:29}})
test('only observed rival energy harvest contributes, and stale pressure expires',()=>{
  const i=line()
  for(let t=481;t<=500;t++)observeLine(i,field(),t,false)
  const row=valueLine('a',i,300,500,estimate)
  assert.equal(row.pressure,80)
  assert.equal(row.remaining,900)
  assert.equal(row.work,2)
  assert.equal(row.denial,240)
  observeLine(i,null,622,false)
  assert.equal(i.market.pressure,0)
})
test('contested supply wins against equal open room, empty source offers no denial',()=>{
  const i=line()
  for(let t=401;t<=500;t++)observeLine(i,field(),t,false)
  const contested=valueLine('a',i,300,500,estimate)
  const empty=valueLine('a',{...i,market:{...i.market,remaining:0}},300,500,estimate)
  const other=valueLine('b',{...i,market:{...i.market,work:0,pressure:0}},300,500,estimate)
  assert.equal(empty.denial,0)
  const result=selectLine([other,contested],null,500,500,true,false)
  assert.equal(result.target,'a')
  assert.equal(result.reason,'contest')
  assert.equal(selectLine([empty,other],null,500,500,true,false).target,'b')
})
test('mature flow is measured and persistent under-performance redirects a committed fleet',()=>{
  const i=line()
  observeLine(i,field(),1,true)
  i.delivered=45;i.spent=300
  observeLine(i,null,301,true)
  i.delivered=90
  observeLine(i,null,601,true)
  const stale=valueLine('a',i,300,601,estimate)
  const next=valueLine('b',{...i,market:{}},300,601,estimate)
  assert.equal(stale.flowNet,45)
  assert.equal(stale.rate,0.15)
  assert(stale.stalled)
  const decision=selectLine([stale,next],'a',601,1,true,false)
  assert.equal(decision.target,'b')
  assert.equal(decision.reason,'redirect')
  assert.equal(decision.switched,true)
  assert.equal(selectLine([stale,next],'a',601,540,true,false).target,'a')
  assert.equal(selectLine([stale,next],'a',601,1,false,false).target,'a')
  assert.equal(selectLine([stale,next],'a',601,1,false,true).target,null)
  observeLine(i,null,602,false)
  assert(!i.market.flow)
})
test('invalid incumbent cannot lock us into an unavailable room',()=>{
  const b={name:'b',score:5}
  assert.equal(selectLine([b],'a',10,1,true,false).target,'b')
  assert.equal(selectLine([],'a',10,1,true,false).target,null)
  assert.equal(selectLine([{name:'a',score:4500,steps:30,rate:6},{name:'b',score:4650,steps:30}],'a',1000,1,true,false).target,'a')
})
test('composes with the actual dual source opening',()=>{
  const mods=require('../build.cjs').compile('E53N17').modules
  require('../b/policy.cjs').install(mods,'C')
  require('../b/dual.cjs').install(mods)
  install(mods)
  new Function(mods.u18remote)
  assert(mods.u18remote.includes('status.choice=selectLine'))
  assert(mods.u18remote.includes('explore && c.room.name === home'))
})

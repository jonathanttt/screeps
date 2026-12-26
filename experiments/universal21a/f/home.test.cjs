'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {install,gap,reassign,forecast}=require('./home.cjs')
const {match}=require('../e/match.cjs')
const e=match(717435,0,'E')
const code=e.modules[e.candidate],f=install({...code})
const harness=(fn,env)=>new Function(...Object.keys(env),'return ('+fn.toString()+')')(...Object.values(env))

test('Only home operations and supply models change in the domestic overlay',()=>{
  assert.deepEqual(Object.keys(f).filter(k=>f[k]!==code[k]).sort(),['economy','supply','u16scale','u18adaptive'])
  for(const source of Object.values(f))new Function(source)
  assert.throws(()=>install({...f}))
})

test('Pioneers take an uncovered post, graduate, and return to cover a supply failure',()=>{
  const Memory={v13eStatus:{}}
  const assign=harness(reassign,{Memory,WORK:'work',FIND_MY_CONSTRUCTION_SITES:1})
  const fields=[{i:0,posts:[0,1,2]}],seats=[{},{}],sp={room:{find:()=>[]}}
  const unit=(role,slot,work)=>({memory:{role,field:0,slot},ticksToLive:700,
    getActiveBodyparts:()=>work,pos:{isNearTo:()=>true}})
  const pioneer=unit('w',0,2),m=unit('m',0,3),second=unit('m',1,3)
  function run(crew){
    const miners=crew.slice(),workers=[pioneer]
    assign(sp,fields,seats,miners,workers,[],null)
    return {miners,workers}
  }
  assert.equal(run([m]).miners[1],pioneer)
  assert.equal(pioneer.memory.fPost,1)
  assert.equal(pioneer.memory.slot,0)
  assert.equal(run([m,second]).workers[0],pioneer)
  assert.equal(pioneer.memory.graduated,true)
  assert.equal(run([]).miners[0],pioneer)
  assert.equal(pioneer.memory.graduated,false)
})

test('Borrow spare workers only when the mine remains staffed and construction is clear',()=>{
  const Memory={v13eStatus:{}},assign=harness(reassign,{Memory,WORK:'work',FIND_MY_CONSTRUCTION_SITES:1})
  const sites=[]
  const sp={room:{find:()=>sites}}
  function unit(role,slot,parts,ttl){
    return {memory:{role,slot,field:0,infra:role==='b'},ticksToLive:ttl,getActiveBodyparts:()=>parts,pos:{isNearTo:()=>true}}
  }
  const miner=unit('m',0,5,1200),old=unit('m',0,4,120),builder=unit('b',0,1,200),u=unit('u',0,2,500)
  const run=n=>{
    const miners=[old,miner],workers=[u]
    assign(sp,[{i:0,posts:[0,1]}],Array.from({length:n},()=>({})),miners,workers,[builder])
    return {miners,workers}
  }
  assert.deepEqual(run(3),{miners:[miner],workers:[u,old,builder]})
  assert.equal(old.memory.slot,0)
  assert.equal(old.memory.fSeat,1)
  assert.equal(builder.memory.fSeat,2)
  assert.deepEqual(run(1).workers,[u])
  sites.push({})
  assert.deepEqual(run(3).workers,[u,old])
})

test('V19B handles out-of-order loads, spend-before-arrival, and skipping an assigned cargo',()=>{
  const early={eta:0,energy:10},late={eta:6,energy:18}
  const d={work:3,stock:4,incoming:[late,early]}
  assert.equal(gap(d),7)
  assert.equal(gap(d,early),17)
  assert.equal(gap({...d,stock:36}),0)
})

test('Do not divert a truck if doing so prevents meeting the upcoming spawn bill',()=>{
  const choose=harness(forecast,{gap,E:'energy'})
  const d={work:5,stock:0,pos:{},i:1}
  const sp={spawning:{remainingTime:8}}
  const make=(amount,distance)=>({delay:0,t:{ticksToLive:100,memory:{out:true},pos:{getRangeTo:p=>p===sp?1:distance},store:{energy:amount}}})
  const a=make(50,1),b=make(150,8),s={}
  assert.equal(choose(sp,[d],[a,b],180,s),undefined)
  assert.equal(s.loss,60)
  assert.equal(choose(sp,[d],[a,b],140,s),a.t)
  assert.equal(a.t.memory.dock,1)
  assert.equal(s.priority,1)
})

test('The E early queue now funds marginal seats through V20, while protecting floor WORK',()=>{
  const Memory={v13eStatus:{decision:{mode:'expand',workCap:25},economy:{mode:'expand',rate:10,stock:0}}}
  const vars={Game:{time:50},Memory,RESOURCE_ENERGY:'energy',WORK:'work',CARRY:'carry',MOVE:'move',
    CREEP_LIFE_TIME:1500,BODYPART_COST:{work:100,carry:50,move:50}}
  const build=(src,symbol='module.exports',deps={})=>new Function('module','require',...Object.keys(vars),src+'\nreturn '+symbol)({},k=>deps[k],...Object.values(vars))
  const economy=build(f.economy)
  const run=build(f.u16scale,'homeBudget',{economy})
  const crew=[]
  function add(role,slot,n,field){
    crew.push({memory:{role,slot,field},body:Array.from({length:n},()=>({type:role==='c'?'carry':'work'})),ticksToLive:500})
  }
  for(let i=0;i<2;i++){add('m',0,5,i);add('c',0,6,i)}
  const input={crew,seatCount:9,sp:{room:{controller:{level:2},energyCapacityAvailable:700}},
    fields:[0,1].map(i=>({i,delivery:5,weight:6,posts:[0]})),P:{costs:[5,6,0,0,9]}}
  add('u',0,5,0);add('w',1,5,1);add('w',2,5,0)
  assert.equal(run(input).memory.role,'u')
  add('u',3,5,1)
  assert.equal(run(input).idle,true)
  assert.equal(Memory.v13eStatus.economy.fund,false)
  Memory.v13eStatus.economy.rate=25
  assert.equal(run(input).memory.role,'u')
  assert.equal(Memory.v13eStatus.economy.fund,true)
})

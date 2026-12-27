'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const {apply}=require('./pressure.cjs')
const fixture=require('../four/map.cjs').match(395811771,0,['E','B','Counter+','C'])
const base=fixture.modules[fixture.candidate]

function scenario(genes={}) {
  const m=apply(base,genes)
  const enemies=[],shots=[],births=[]
  const room={name:'remote',find:key=>key===1?enemies:[{pos:{x:14,y:10}}]}
  const home={name:'base',controller:{level:3},energyAvailable:700,energyCapacityAvailable:700}
  const unit=(x,parts,role,local=false,energy=0)=>({
    room:local?home:room,store:{energy},hits:600,hitsMax:600,ticksToLive:1000,
    getActiveBodyparts:k=>parts[k]||0,
    pos:{x,y:10,getRangeTo:c=>Math.abs(x-(c.pos||c).x),isNearTo:c=>Math.abs(x-c.pos.x)<=1,
      findClosestByRange:()=>null},
    memory:{role,target:'remote',remote:role==='rm',block:role==='intercept'},
    moveTo:()=>0,rangedAttack:t=>{shots.push(t);return 0}
  })
  const Game={time:1000,creeps:{},rooms:{base:home,remote:room},map:{describeExits:n=>n==='base'?['remote']:['base']}}
  const Memory={v13e:{outposts:{rooms:{remote:{paid:1000,back:0}}}},v13eStatus:{remote:{n:{back:4500}}}}
  const ctx=vm.createContext({Game,Memory,RANGED_ATTACK:'r',ATTACK:'a',HEAL:'h',WORK:'w',
    MOVE:'m',CLAIM:'q',TOUGH:'t',CARRY:'c',FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,OK:0})
  const modules={leanBank:{bid:()=>{}}}
  ctx.require=k=>modules[k]||assert.fail('unexpected module '+k)
  for(const name of ['desk','lanes','siege','block']) {
    modules[name]=vm.runInContext('(function(){const module={exports:{}};'+m[name]+'\nreturn module.exports})()',ctx)
  }
  const state={j:{},orders:[]}
  const own=[unit(4,{w:5},'m',true),unit(5,{c:6},'c',true)]
  const sp={room:home,spawnCreep:(body,name,o)=>{births.push(o.memory);return 0}}
  const step=()=>modules.block(sp,[],[],state,own)
  return {sp,step,unit,enemies,shots,births,own,state,Memory,Game,room,siege:modules.siege}
}

test('pure parameterized E transformation covers both phases and preserves home and succession',()=>{
  const copy={...base}
  const m=apply(base,{raid:1,cut:0,focus:1,name:'not in sandbox'})
  assert.deepEqual(copy,base)
  assert.deepEqual(Object.keys(m).filter(k=>m[k]!==base[k]).sort(),['block','he_u18remote','siege','u18remote'])
  for(const k of ['block','siege','u18remote','he_u18remote']) new vm.Script(m[k])
  for(const k of ['u18remote','he_u18remote'])assert.match(m[k],/siege'\).keep/)
  assert.doesNotMatch(m.siege,/not in sandbox|\bseed\b|\.owner|\.username|[WE]\d+[NS]\d+/)
  assert.notEqual(m.siege,apply(base).siege)
  for(const changes of [{raid:1.1},{focus:-.1},{cut:NaN}])assert.throws(()=>apply(base,changes))
})
test('only observed productive targets justify an offensive order, receipt expires',()=>{
  const w=scenario()
  const empty=w.unit(12,{c:7})
  w.enemies.push(empty)
  w.step()
  assert.equal(w.births.length,0)
  empty.store.energy=250
  w.step()
  assert.equal(w.births[0].v21i,'raid')
  const record=w.Memory.counterRooms.remote
  assert(w.siege.prize(record,w.Game.time)>0)
  assert.equal(w.siege.prize(record,w.Game.time+180),0)
  assert.equal(w.Memory.escortReceipt,undefined)
})
test('a high-value guarded miner calls for two shooters without preempting a home replacement',()=>{
  const w=scenario({raid:1})
  w.own.push(w.unit(11,{r:2},'intercept'))
  w.enemies.push(w.unit(13,{w:4}),w.unit(12,{r:1}))
  w.state.j={due:'c'}
  w.step()
  assert.equal(w.births.length,0)
  w.state.j={floor:true}
  w.step()
  assert.equal(w.births.length,0)
  w.state.j={}
  w.step()
  assert.equal(w.births[0].role,'intercept')
  assert.equal(w.state.orders[0].cost,700)
})
test('two guards focus extraction, then switch to direct danger to a nearby friendly worker',()=>{
  const w=scenario({focus:1})
  w.own.push(w.unit(10,{r:2},'intercept'),w.unit(11,{r:2},'intercept'))
  const miner=w.unit(13,{w:4}), gun=w.unit(12,{r:1})
  w.enemies.push(gun,miner)
  w.step()
  assert.deepEqual(w.shots,[miner,miner])
  w.own.push(w.unit(9,{w:4},'rm'))
  w.step()
  assert.deepEqual(w.shots.slice(2),[gun,gun])
})
test('confirmed escort is charged once to its assigned room, failed order costs nothing',()=>{
  const w=scenario()
  const account=w.Memory.v13e.outposts.rooms.remote
  w.own.push(w.unit(9,{w:4},'rm'))
  w.enemies.push(w.unit(12,{r:2}))
  w.step()
  const receipt=w.Memory.escortReceipt
  assert.equal(receipt.cost,700)
  w.siege.settle(w.sp,1000)
  assert.equal(account.coverCost,undefined)
  w.siege.settle(w.sp,1001)
  assert.equal(account.coverCost,undefined)
  w.Memory.escortReceipt=receipt
  w.sp.spawning={name:receipt.name}
  w.siege.settle(w.sp,1001)
  w.siege.settle(w.sp,1002)
  assert.equal(account.coverCost,700)
})
test('only mature persistent losses curb optional bids, no global recall or double charge',()=>{
  const w=scenario({cut:1}),line={paid:500,back:0}
  for(let j=0;j<=1300;j+=50){
    if(j===700)line.coverCost=700
    w.siege.review(line,j)
    if(j<=1200)assert(!line.brake)
  }
  assert(line.brake>1300)
  const allow=(role,reason,room='asset',capacity=200)=>w.siege.keep({room,role,reason,d:{miners:1,capacity}},{asset:line},1300)
  assert(!allow('rc','scale'))
  assert(!allow('rv','package'))
  assert(allow('rc','scale','safe'))
  assert(allow('rc','replace'))
  assert(allow('rc','scale','asset',0))
  line.back=950
  w.siege.review(line,1350)
  assert.equal(line.brake,undefined)
})
test('genes tune objectives, paired fire and eligibility without extra observation',()=>{
  const low=scenario({raid:0,focus:0,cut:0}),high=scenario({raid:1,focus:1,cut:1})
  assert.equal(low.siege.extra(1,500),1)
  assert.equal(high.siege.extra(1,500),4)
  const c=low.unit(12,{r:2}),ally=low.unit(11,{r:2}),prey=low.unit(13,{w:2})
  assert.equal(low.siege.overlap(c,prey,[c,ally]),0)
  assert(high.siege.overlap(c,prey,[c,ally])>0)
  const line={paid:100}
  low.siege.review(line,500)
  assert.equal(line.flowTest,undefined)
})

'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const {crossings,size,gate,rotate}=require('./lanes.js')
const {apply}=require('./index.js')

test('E builds both production phases above B and keeps C rescue logic',()=>{
  const r=require('../../../p/match.cjs').match(395811771,0)
  const m=require('../../challenger.cjs').apply(r.modules[r.candidate],'B')
  const backup={...m}
  const e=apply(m)
  assert.deepEqual(m,backup)
  assert.notEqual(e.desk,m.desk)
  assert.equal(e.main,m.main)
  assert.equal(e.localSight,m.localSight)
  assert.match(e.block,/if\(!part\(c,RANGED_ATTACK\)\)/)
  for(const key of ['lanes','block','u18remote','he_u18remote']) new vm.Script(e[key])
  for(const key of ['u18remote','he_u18remote']){
    assert.match(e[key],/lanes'\).rotate/)
    assert.match(e[key],/lanes'\).gate/)
    assert.match(e[key],/truck:cost\(carrier\),payload/)
    assert.match(e[key],/scale\(d,cargo,orderSize,j.work/)
    assert.doesNotMatch(e[key],/const next=fleet.filter/)
  }
  assert.doesNotMatch(e.lanes,/Game\.time|\.owner|\.username|\bseed\b|\bversion\b|[WE]\d+[NS]\d+/)
})

test('two-room supply follows its own sampled exit in both directions, including separate spare/claim routes',()=>{
  const p=(roomName,x,y)=>({roomName,x,y})
  const legs=crossings([p('home',49,5),p('pass',0,5),p('pass',11,49),p('mine',11,0),p('mine',13,3)],p('home',48,4))
  const info={path:['home','pass','mine'],source:{legs},spare:{id:2,legs:{pass:{home:[0,6]}}},ctrl:{legs:{pass:{mine:[10,49]}}}}
  const c={room:{name:'pass'},memory:{role:'rc',line:1}}
  assert.deepEqual(gate(c,info,'home'),[0,5])
  assert.deepEqual(gate(c,info,'mine'),[11,49])
  c.memory.line=2
  assert.deepEqual(gate(c,info,'home'),[0,6])
  c.memory.role='rv'
  assert.deepEqual(gate(c,info,'mine'),[10,49])
  c.memory.stuck=5
  assert.equal(gate(c,info,'mine'),null)
  assert.deepEqual(legs.home.pass,[49,5])
  assert.deepEqual(legs.mine.pass,[11,0])
})

test('size smaller followup trucks only with established, quiet, short routes',()=>{
  const d={goal:430,cycle:85,ground:30}
  assert.equal(size(7,d,350,false),3)
  assert.equal(size(7,d,0,false),7)
  assert.equal(size(7,d,350,true),7)
  for(const change of [{cycle:165},{ground:220},{contested:true}])assert.equal(size(7,{...d,...change},350,false),7)
})

function unit(role='rc',line='old',target='quiet') {
  return {room:{name:'home'},ticksToLive:700,store:{energy:0,getCapacity:()=>250},memory:{role,line,target,stuck:9,gate:{},_move:{},withdrawn:true}}
}
function line(id='new',delta=150,room='safe') {
  return {source:{id},crew:[],info:{back:3000,paid:1200},d:{miners:1,capacity:250,goal:250+delta,ground:0,cycle:100},room}
}
const transfer=(units,fleet,bids=[])=>rotate('home',units,{safe:{reach:true},quiet:{reach:true}},fleet,bids,'energy')
test('a single truck covers the shortfall and only its duplicate order is cancelled',()=>{
  const a=unit(),b=unit(),l=line(),bids=[{role:'rc',line:'new'},{role:'rm',line:'new'}]
  assert.equal(transfer([a,b],[l],bids),1)
  assert.deepEqual(l.crew,[a])
  assert.deepEqual(bids,[{role:'rm',line:'new'}])
  assert.deepEqual(a.memory,{role:'rc',line:'new',target:'safe'})
  assert.equal(b.memory.line,'old')
  assert.equal(transfer([unit(),unit()],[line('new',405)]),2)
})
test('no duplicate miners or dispatch on top of a pending birth',()=>{
  const a=unit('rm'),b=unit('rm'),l=line()
  l.d.miners=0
  assert.equal(transfer([a,b],[l]),1)
  const waiting=unit('rc','new','safe')
  waiting.spawning=true
  assert.equal(transfer([unit(),waiting],[line()]),0)
})
test('loaded trucks stay on account, moving and short-lived units stay assigned, risk and loss stops veto transfers',()=>{
  const a=unit(),b=unit(),c=unit()
  a.store.energy=1
  b.ticksToLive=210
  c.room.name='pass'
  const l=line()
  l.d.cycle=180
  assert.equal(transfer([a,b,c],[l]),0)
  for(const update of [{avoid:true},{info:{foreign:true}},{info:{until:1}}])assert.equal(transfer([unit()],[Object.assign(line(),update)]),0)
})
test('an operating route keeps a safety buffer, but surplus supply can move',()=>{
  const a=unit(),old=line('old',-120,'quiet')
  old.crew=[a]
  assert.equal(transfer([a],[old,line()]),0)
  old.d.capacity=500
  assert.equal(transfer([a],[old,line()]),1)
  assert.equal(old.crew.length,0)
})
test('two guards concentrate fire on a reachable weapon without targeting by owner',()=>{
  const ctx=vm.createContext({module:{},RANGED_ATTACK:'r',ATTACK:'a'})
  vm.runInContext(require('node:fs').readFileSync(require.resolve('./lanes.js'),'utf8'),ctx)
  const {focus}=ctx.module.exports
  const make=x=>({room:{name:'pass'},hits:400,hitsMax:400,pos:{x,getRangeTo:a=>Math.abs(x-a.pos.x)},getActiveBodyparts:p=>p==='r'?2:0})
  const a=make(1),b=make(4),solo=make(0),both=make(3),far=make(15)
  assert.equal(focus(a,[solo,both,far],[a,b],()=>0),both)
  solo.hits=20
  assert.equal(focus(a,[solo,both],[a,b],()=>0),solo)
  assert.equal(focus(a,[far],[a,b],()=>0),undefined)
})

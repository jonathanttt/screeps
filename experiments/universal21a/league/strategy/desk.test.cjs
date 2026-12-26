'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const {apply}=require('../challenger.cjs')
const {growth,workforce,portfolio,corps}=require('./desk.js')
const {match,hash}=require('../../p/match.cjs')
const r=match(69525677,0), p=r.modules[r.candidate]
const original=hash(p), a=apply(p,'A'), b=apply(p,'B')
test('both challengers preserve the input, survey channels and build identifiers',()=>{
  assert.notEqual(hash(a),hash(b))
  for (const m of [a,b]){
    assert.equal(hash(p),original)
    for (const k of ['main','localSight','hf_main','he_main','jControl','leanBank']) assert.equal(m[k],p[k])
    for (const k of ['desk','block','u16scale','he_u16scale','u18remote','he_u18remote','infra','he_infra']) {
      assert.notEqual(m[k],p[k])
      assert.doesNotMatch(m[k],/[WE]\d+[NS]\d+/)
      new vm.Script(m[k])
    }
  }
  assert.throws(()=>apply(p,'unknown'))
})
test('growth purchases the chosen sustainable field body without exceeding energy',()=>{
  for (const deep of [false,true]) {
    for(let level=1;level<=6;level++) {
      assert(growth(level,deep)<=[0,0,5,10,20,30,40][level])
    }
  }
  for(let cap=300;cap<=1000;cap+=50)for(const danger of [true,false]) {
    const {r,h}=corps(cap,danger)
    assert(r>0 && 200*r+300*h<=cap)
  }
  assert.deepEqual(corps(300,true),{r:1,h:0})
  assert.deepEqual(corps(300+50*growth(3,false),true),{r:2,h:1})
  assert.deepEqual(corps(300+50*growth(4,true),true),{r:2,h:2})
})
test('productive surplus raises the upgrade ceiling and dry deliveries reduce growth',()=>{
  const high={home:20,inbound:16}
  assert.equal(workforce(high,30),30)
  assert.equal(workforce(high,3),15)
  assert.equal(workforce({home:20,inbound:0},20),14)
})
test('only deep expansion with confirmed receipts and serviceable mines can bid for a package',()=>{
  const account={back:6000,paid:2200,last:990}
  const line={d:{cycle:110,work:3,capacity:550,ground:70}}
  const check=(deep,changes={},lines=[line,line],power=0)=>portfolio(deep,{...account,...changes},lines,0,power,1000)
  assert.equal(check(false),false)
  assert.equal(check(true),true)
  for(const changed of [{back:2000},{paid:3100},{last:200},{strikes:1},{foreign:true}])
    assert.equal(check(true,changed),false)
  assert.equal(check(true,{},[line]),false)
  assert.equal(check(true,{},[line,line],4),false)
})

function scene(m,capacity){
  const calls=[], body=[], bids=[], state={orders:[],j:{}}
  const home={name:'home',controller:{level:4},energyAvailable:capacity,energyCapacityAvailable:capacity}
  const front={name:'front',controller:{},find:()=>[enemy]}
  const unit=(room,x,parts,role,extra={})=>({
    room,hits:600,hitsMax:600,store:{energy:0},owner:{username:'hidden'},memory:{role,...extra},
    ticksToLive:500, getActiveBodyparts:key=>parts[key]||0,
    pos:{x,y:15,getRangeTo:c=>Math.abs(c.pos.x-x),isNearTo:c=>Math.abs(c.pos.x-x)<=1,
      getDirectionTo:()=>4,findClosestByRange:()=>null},
    heal:t=>calls.push(['heal',t]),rangedAttack:t=>{calls.push(['shot',t]);return 0},
    move:d=>calls.push(['move',d]),moveTo:t=>calls.push(['walk',t])
  })
  const enemy=unit(front,13,{r:3})
  const own=[unit(home,1,{w:5},'m'),unit(home,2,{c:6},'c'),unit(front,9,{w:3},'rm',{remote:true})]
  const sp={room:home,spawnCreep:parts=>{body.push([...parts]);return 0}}
  const Game={time:980,rooms:{home,front},map:{describeExits:r=>r==='home'?['front']:['home']}}
  const Memory={v13e:{},v13eStatus:{remote:{activeN:['front'],target:'front'}}}
  const ctx=vm.createContext({Game,Memory,OK:0,FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,
    MOVE:'m',TOUGH:'t',CARRY:'c',WORK:'w',ATTACK:'a',RANGED_ATTACK:'r',CLAIM:'q',HEAL:'h',
    PathFinder:{search:()=>({path:[{x:8,y:15}]})}})
  const load=src=>vm.runInContext('(function(){const module={exports:{}};'+src+'\nreturn module.exports})()',ctx)
  const desk=load(m.desk)
  ctx.require=key=>key==='desk'?desk:key==='leanBank'?{bid:n=>bids.push(n)}:assert.fail(key)
  const step=()=>load(m.block)(sp,[],[],state,own)
  return {step,calls,state,unit,front,own,home,body,bids,Game}
}
test('military invoices match actual parts, protect home replacements, expire pending priority',()=>{
  for (const [m,cap] of [[a,700],[b,1000]]) {
    const w=scene(m,cap)
    w.state.j={floor:true}
    w.step()
    assert(!w.body.length)
    w.state.j={}
    w.home.energyAvailable=600
    w.step()
    assert.deepEqual(w.bids,[cap])
    assert(w.state.j.coverBid)
    w.state.j={};w.Game.time+=73
    w.step()
    assert(!w.state.j.coverBid)
    w.home.energyAvailable=cap
    w.step()
    assert.equal(w.body.length,1)
    const charge=w.body[0].reduce((s,k)=>s+({m:50,r:150,h:250,t:10}[k]),0)
    assert.equal(charge,cap)
    assert.equal(charge,w.state.orders[0].cost)
  }
})
test('an injured guard can heal, shoot and withdraw on the same tick',()=>{
  const w=scene(a,700)
  const c=w.unit(w.front,10,{h:1,r:2},'intercept',{block:true,target:'front'})
  c.hits=300
  w.own.push(c)
  w.step()
  assert.deepEqual(w.calls.map(t=>t[0]),['heal','shot','move'])
  assert.equal(w.calls[0][1],c)
})
test('two adjacent guards can both support the same wounded unit and shoot',()=>{
  const w=scene(b,1000)
  const add=x=>w.unit(w.front,x,{h:2,r:2},'intercept',{block:true,target:'front'})
  const c=add(10),d=add(11)
  d.hits=540
  w.own.push(c,d)
  w.step()
  assert.deepEqual(w.calls.filter(t=>t[0]==='heal').map(t=>t[1]),[d,d])
  assert.equal(w.calls.filter(t=>t[0]==='shot').length,2)
})

test('a guard down to its last HEAL recovers before any weapon checks',()=>{
  for (const [policy,expected] of [[a,[]],[apply(p,'C'),['heal']]]){
    const w=scene(policy,500)
    const guard=w.unit(w.front,10,{h:1},'intercept',{block:true,target:'front'})
    guard.hits=96
    guard.hitsMax=400
    w.own.push(guard)
    w.step()
    assert.deepEqual(w.calls.map(c=>c[0]),expected)
    if(expected.length)assert.equal(w.calls[0][1],guard)
  }
})
test('guard preserves a MOVE at 101 hits without changing the invoice',()=>{
  for (const cap of [500,700]){
    const w=scene(apply(p,'C'),cap)
    w.step()
    assert.equal(w.body.length,1)
    assert.deepEqual(w.body[0].slice(-2),['m','h'])
    assert.equal(w.state.orders[0].cost,cap)
  }
})

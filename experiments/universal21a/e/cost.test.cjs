'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const C=require('@screeps/common/lib/constants')
const {create}=require('./cost.cjs')

const rooms=['home','other','wild']
const players=[{room:0,version:'V21.A'},{room:1,version:'V10'}]
function unit(name,user=0,body=[C.CARRY,C.MOVE],opts={}){
  return {_id:name,type:'creep',name,user,room:rooms[user],body:body.map(type=>({type})),
    x:10,y:10,store:{energy:0},...opts}
}
function make(){
  const m=create(rooms,players,o=>o.user,C),controller={room:'home',type:'controller',x:13,y:10}
  let t=0
  return (list,creeps={},logs=[])=>{
    m.step(++t,[controller,...list],logs,players.map(()=>({creeps})))
    return m.snapshot()
  }
}

test('newborns billed once, external car classification uses birth field even after reassigning',()=>{
  const run=make()
  const list=[unit('a'),unit('b'),unit('c',1),unit('d',1),unit('e',1,[C.MOVE])]
  const roles={a:{role:'c'},b:{role:'rc'},c:{role:'c',field:0},d:{role:'c',field:2},e:{scout:true}}
  const spawning=list.map(c=>({...c,spawning:true}))
  const first=run(spawning,roles)
  const swapped={...roles,b:{role:'c'},d:{role:'c',field:0}}
  assert.deepEqual(run(spawning,swapped),first)
  assert.deepEqual(run(list,swapped),first)
  assert.deepEqual(run([unit('b',0,undefined,{room:'wild'})],swapped),first)
  assert.deepEqual(first.map(s=>s.spawn),[200,250])
  for(const s of first){
    assert.equal(s.homeCarCount,1)
    assert.equal(s.remoteCarCount,1)
    assert.equal(s.homeCars,100)
    assert.equal(s.remoteCars,100)
    assert.equal(s.cars,200)
  }
})

test('unboosted upgrade log, not creep inventory, determines effective WORK',()=>{
  const run=make(),u=unit('u',0,[C.MOVE,C.WORK,C.WORK,C.CARRY]),w=unit('w',0,[C.WORK,C.CARRY])
  const roles={u:{role:'u'},w:{role:'w'}}
  const event=(objectId,n)=>({event:C.EVENT_UPGRADE_CONTROLLER,objectId,data:{energySpent:n,amount:n}})
  run([{...u,spawning:true}],roles)
  const [idle]=run([u,w],roles)
  assert.equal(idle.workTicks,0)
  assert.equal(idle.upgraderSpawn,300)
  assert.equal(idle.upgraderCount,1)
  const [ready]=run([{...u,x:9,store:{energy:1}}],roles,[JSON.stringify([event('u',2),event('w',1)])])
  assert.equal(ready.workTicks,2)
  assert.equal(ready.rangeWork,2)
  assert.equal(ready.emptyWork,2)
  assert.equal(ready.usedWork,2)
  assert.equal(ready.upgrade,3)
  const [done]=run([],{})
  assert.equal(done.workTicks,4)
  assert.equal(done.emptyWork,2)
  assert.equal(done.rangeWork,2)
  assert.equal(done.usedWork,2)
  assert.equal(ready.workTicks,2)
})
test('own-room construction, repair and tower action costs exclude foreign work and repair HP',()=>{
  const run=make()
  run([unit('b'),unit('x',1),{type:'tower',_id:'t',room:'home',user:0}])
  const ev=(event,objectId,amount,energySpent)=>({event,objectId,data:{amount,energySpent}})
  const [a,b]=run([],{},[
    [ev(C.EVENT_BUILD,'b',5),ev(C.EVENT_REPAIR,'b',100,1),ev(C.EVENT_REPAIR,'t',800,10),ev(C.EVENT_BUILD,'x',10)],
    [ev(C.EVENT_BUILD,'x',2)], [ev(C.EVENT_BUILD,'b',20)]])
  assert.equal(a.build,5)
  assert.equal(b.build,2)
  assert.equal(a.repair,11)
  assert.equal(a.tower,0)
  run([{type:'tower',_id:'t',room:'home',user:0}])
  const [c]=run([],{},[[ev(C.EVENT_ATTACK,'t',500)]])
  assert.equal(c.tower,10)
})
test('observations must be contiguous',()=>{
  const a=create(rooms,players,o=>o.user,C)
  a.step(1,[],[],[])
  assert.throws(()=>a.step(3,[],[],[]),/Missing cost/)
})

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const study=require('./lifeline.cjs'),reserve=require('./lifeline-policy.js')
test('opening comparison takes one common pre-unlock tick, with signed changes and explicit home matching',()=>{
 const {pair}=require('./opening-delta.cjs')
 const frame=(tick,score,rcl)=>({tick,score,rcl,delivered:0,upgrades:score,spawn:0,military:0})
 const base={seat:1,home:'W1N3',seed:1,limit:150}
 const a={...base,version:'Lifeline',rcl3:100,rotation:2,samples:[frame(50,75,2),frame(100,90,3),frame(150,99,3)]}
 const b={...base,version:'Dividend',rcl3:132,rotation:3,samples:[frame(50,40,2),frame(100,75,2),frame(150,101,3)]}
 const result=pair(a,b)
 assert.deepEqual([result.tick,result.before.score,result.after.score,result.end.score],[50,35,-37,-2])
 assert.throws(()=>pair(a,{...b,home:'W2N4'}))
})
test('preserve the three other finalists and bind the policy to four different homes on each unseen map',()=>{
  const jobs=study.plan()
  assert.deepEqual(jobs,require('./lifeline-lock.json'))
  assert.equal(jobs.length,8)
  assert.equal(new Set(jobs.map(j=>j.terrain)).size,2)
  const {Dividend,Lifeline}=study.roster()
  const changes=Object.keys(Lifeline.m).filter(k=>Dividend.m[k]!==Lifeline.m[k]).sort()
  assert.deepEqual(changes,['he_u18adaptive','iCampaign','jControl','lifeline','relief','u18adaptive'])
  for(const k of changes)new Function(Lifeline.m[k])
})
test('hold the assigned vehicle but release it on restock, broken mining, military danger or loss of spare truck',()=>{
  Object.assign(global,{WORK:'work',MOVE:'move',RESOURCE_ENERGY:'energy',ATTACK:'attack',RANGED_ATTACK:'ranged',
     FIND_HOSTILE_CREEPS:3,Game:{time:800},Memory:{}})
  const room={controller:{level:3},energyCapacityAvailable:450,find:()=>[],name:'W2N2'}
  const workers=[{memory:{slot:0},pos:{inRangeTo:()=>true},store:{energy:5},getActiveBodyparts:()=>2}]
  const stores=[null],flows=[{team:[{ticksToLive:100}]}],war={}
  const cars=[2,4,9].map((n,i)=>({id:i+1,name:'t'+i,room,memory:{out:true},store:{energy:100},ticksToLive:250,
    getActiveBodyparts:()=>2,pos:{getRangeTo:()=>n}}))
  const step=()=>reserve({room},workers,cars,[{bay:0}],[{}],stores,flows,war)
  assert.equal(step(),cars[0])
  Game.time++
  room.energyCapacityAvailable=750
  cars[0].pos.getRangeTo=()=>6
  assert.equal(step(),cars[0])
  assert.equal(Memory.lifeline.low,1)
  assert.equal(Memory.lifeline.assigned,2)
  stores[0]={amount:11}
  assert.equal(step(),undefined)
  stores[0]=null
  flows[0].team[0].ticksToLive=50
  assert.equal(step(),undefined)
  flows[0].team[0].ticksToLive=200
  war.blockRemote=true
  assert.equal(step(),undefined)
  war.blockRemote=false
  room.find=()=>[{getActiveBodyparts:()=>1}]
  assert.equal(step(),undefined)
  room.find=()=>[]
  cars.pop()
  assert.equal(step(),undefined)
  assert.equal(Memory.lifeline.assigned,2)
})
test('credit only a confirmed handoff to an upgrader by the dispatched vehicle on the same tick',()=>{
  const track=study.tracker(0)
  const ctx={mem:[{creeps:{worker:{role:'u'},truck:{role:'c',relief:true}},lifeline:{at:50,vehicle:'bid',assigned:1}}],
    all:[{_id:1,name:'worker',room:'a',type:'creep',store:{}},{_id:2,name:'truck',room:'a',type:'creep',spawning:true}],
    owner:()=>0,C:{EVENT_TRANSFER:2},result:{rooms:['a'],players:[{room:0}]},switchI:{league:[{}]}}
  const tx=(targetId,objectId='bid',resourceType='energy')=>({event:2,objectId,data:{targetId,amount:40,resourceType}})
  const logs=[JSON.stringify([tx(1),tx(2),tx(1,'x'),tx(1,'bid','power')])]
  for(const tick of [1,50,100])track({...ctx,tick,logs})
  const a=ctx.switchI.league[0].lifeline
  assert.equal(a.firstPaid,50)
  assert.equal(a.handoffs,1)
  assert.equal(a.energy,40)
  assert.equal(a.starts,1)
  assert.equal(a.dryTicks,3)
})

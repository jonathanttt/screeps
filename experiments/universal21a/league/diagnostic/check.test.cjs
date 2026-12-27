'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {names,instruments}=require('./policy.cjs')
const {build,plan}=require('./run.cjs')
global.Memory={}
global.Game={time:5500}
global.RESOURCE_ENERGY='energy'
global.STRUCTURE_EXTENSION='extension'
test('Frozen programs, terrain and hands across all five ablations',()=>{
  const ref=require('../evolve/final.json').jobs[2]
  assert.deepEqual(plan(),require('./plan.json'))
  for(const n of names){
    const {job,r}=build(n)
    assert.equal(job.terrain,ref.terrain)
    assert.deepEqual(job.roles,ref.roles)
    assert.deepEqual(job.normalized.slice(1),ref.normalized.slice(1))
    for(const src of Object.values(r.modules[r.candidate]))new Function('module','require',src)
  }
})
test('Only Feed releases first four extension withdrawals at partial energy',()=>{
  const sp={room:{energyAvailable:200,energyCapacityAvailable:400},store:{energy:200}}
  const c={memory:{role:'b'},pos:{isNearTo:()=>true},store:{getFreeCapacity:()=>50}}
  const site={structureType:'extension',progressTotal:3000}
  const may=(feed,state={})=>instruments({feed}).mason(c,site,sp,state)
  assert.equal(may(false),false)
  assert.equal(may(true),true)
  assert.equal(may(true,{hold:true}),false)
  sp.room.energyAvailable=130
  assert.equal(may(true),false)
  sp.room.energyAvailable=300
  sp.room.energyCapacityAvailable=500
  assert.equal(may(true),false)
})
test('New escort only. A brake blocks even urgent new births and existing orders stay intact',()=>{
  const book={orders:[{tick:5220,target:'r',tag:'escort',cost:600}]}
  const room={brake:0,back:100}
  Memory={dxCash:{r:[[4900,100]]},v13e:{outposts:{rooms:{r:room}}}}
  const check=(limit,tag='escort')=>instruments({limit}).inspect(book,'r',tag,{urgent:true},200,1500,600,0,true)
  assert.equal(check(false),false)
  assert.equal(check(true),true)
  assert.equal(check(true,'raid'),false)
  room.back+=500
  assert.equal(check(true),false)
  room.brake=5700
  assert.equal(check(true),true)
  assert.equal(book.orders.length,1)
})

const {select,judge}=require('./fitness.cjs')
const draw=require('./draw.json')
test('Fair slate across seeds. A win from one easy seat cannot outweigh two losses',()=>{
  const rows=draw.short.flatMap((seed,i)=>names.map((version,k)=>{
    const n=i===0?Math.pow(100,k):10-k
    return {version,seed,seat:i,growth:n,tail:n,lowDelivery:n,survival:n,delivered:n,upgrades:n,military:0,dead:0}
  }))
  assert.deepEqual(select(rows,names).top,names.slice(0,2))
  assert.throws(()=>select(rows.slice(1),names))
  rows[0].seat=1
  assert.throws(()=>select(rows,names))
})
test('Separate proof of sustained deliveries and growth. No partial rotations',()=>{
  const top=['Feed','Limit']
  const games=draw.rounds.flatMap(seed=>[0,1,2,3].flatMap(rotation=>[...top,'B','C'].map((version,k)=>({
    seed,version,seat:(rotation+k)%4,rotation,growth:10-k,tail:k,lowDelivery:k,survival:1,
    upgrades:2,delivered:1,military:2,dead:1
  }))))
  const s=judge(games,top)
  assert.deepEqual(s.repeat,['Feed'])
  assert.equal(s.evidence[0].lowDelivery,false)
  assert.throws(()=>judge(games.slice(1),top))
})
test('Plans lock three training maps apart from both long maps',()=>{
  const slate=require('./screen.json')
  assert.equal(slate.length,15)
  for(const seed of draw.short){
    const list=slate.filter(r=>r.seed===seed)
    assert.equal(list.length,names.length)
    for(const j of list){
      assert.equal(j.terrain,list[0].terrain)
      assert.deepEqual(j.roles,list[0].roles)
      assert.deepEqual(j.normalized.slice(1),list[0].normalized.slice(1))
    }
    assert(!draw.rounds.includes(seed))
  }
})

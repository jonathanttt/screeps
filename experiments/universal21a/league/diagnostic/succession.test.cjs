'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const quote=require('./succession-policy.js'),study=require('./succession.cjs')
const car=(ticksToLive=750,size=100)=>({ticksToLive,memory:{role:'rc'},store:{getCapacity:()=>size}})
function estimate(opts={}){
  const {crew=[car(80),car(),car(),car(),car(),car()],pending=[],cycle=150,cap=700,ready=true,info={}}=opts
  return quote({work:5,cycle},{cost:70},crew,pending,5,.94,cap,ready,
    {back:2400,paid:1600,...info},6000)
}
test('project haul capacity at arrival, including paid orders and a second retirement',t=>{
  const prior=global.RESOURCE_ENERGY
  t.after(()=>{if(prior===undefined)delete global.RESOURCE_ENERGY;else global.RESOURCE_ENERGY=prior})
  global.RESOURCE_ENERGY='energy'
  const plan=estimate()
  assert.equal(plan.horizon,129)
  assert.equal(plan.capacity,500)
  assert.equal(plan.pairs,5)
  assert(plan.gain>0)
  assert.equal(estimate({pending:[car(1450,250)]}),undefined)
  assert.equal(estimate({crew:[car(130),car()]}),undefined)
  const batch=estimate({crew:[car(145),car(150),car(),car()]})
  assert.equal(batch.retiring,2)
  assert.equal(batch.horizon,171)
  assert.equal(batch.pairs,7)
  assert.equal(estimate({crew:[car(20),car(720,750)]}),undefined)
  assert.equal(estimate({crew:[car(20),car(720,745)]}),undefined)
  for(const opts of [{ready:false},{cap:600},{cycle:251},...[{brake:6100},{foreign:true},{until:6500},{back:1200},{back:1600}].map(info=>({info}))]){
    assert.equal(estimate(opts),undefined)
  }
})
test('two fresh maps, four seats, same three controls, both remote implementations compile',()=>{
  assert.deepEqual(study.plan(),require('./succession-lock.json'))
  const m=study.roster().Succession.m
  for(const k of ['u18remote','he_u18remote','succession'])assert.doesNotThrow(()=>new Function(m[k]))
  for(const k of ['u18remote','he_u18remote'])assert.match(m[k],/add\('rc','advance'/)
})
test('count purchases once, separate unloading from entering home and reconcile known exit types',()=>{
  const observe=study.tracker(),C={EVENT_ATTACK:1,BODYPART_COST:{carry:50}}
  const mem=[{creeps:{}}],result={rooms:['A'],players:[{room:0}]}
  const cars=['a','b','c','d','e'].map((name,i)=>{
    mem[0].creeps[name]={role:'rc',advance:i===0}
    return {type:'creep',name,_id:name,spawning:true,ageTime:i===1?51:100,room:'B',body:[{type:'carry'}]}
  })
  const frame=(tick,all,logs=[])=>{
    const switchI={league:[{}]}
    observe({all,mem,owner:()=>0,logs,tick,C,result,switchI})
    return switchI.league[0].succession
  }
  assert.equal(frame(1,cars).paid,50)
  frame(2,cars)
  for(const c of cars)c.spawning=false
  frame(49,cars)
  cars[0].room='A'
  cars[0].store={energy:30}
  mem[0].creeps.d.role='u'
  const s=frame(50,[cars[0],cars[3]],[[{event:1,data:{targetId:'c',damage:100}}]])
  assert.deepEqual([s.born,s.entered,s.expired,s.hit,s.changed,s.other],[5,5,1,1,1,1])
  assert.deepEqual([s.advanced,s.paid,s.advancedReturns],[1,50,1])
})
test('maximum contraction reconciles both vehicle stock and tick allocation',()=>{
  const {block}=require('./fleet-review.cjs')
  const renew={entered:0,expired:0,hit:0,other:0,changed:0,advanced:0,offered:0,chosen:0,tried:0,due:0,hold:0,home:0,busy:0,cleared:0,free:0}
  const a={tick:5000,cars:12,born:10,paid:4000,spawn:8000,military:500,del:14000,removals:0,renew}
  const b={...a,tick:6500,cars:3,renew:{...renew,entered:1,expired:9,hit:1,busy:1300,free:200}}
  assert.equal(block(a,b).renew.expired,9)
  assert.throws(()=>block(a,{...b,cars:4}))
  assert.throws(()=>block(a,{...b,renew:{...b.renew,free:199}}))
})
test('a big mean lead requires an actual return and cannot hide weaker seats or losses',()=>{
  const rows=study.plan().flatMap(j=>j.versions.map((version,i)=>({
    seed:j.seed,rotation:j.rotation,seat:j.roles[i],version,
    growth:[100,105,110,150][i],tail:[10,11,12,15][i],survival:-5,military:0,upgrades:0,delivered:0,rest:0,
    renew:{advanced:i===3?1:0,advancedReturns:i===3?1:0},truckSpend:300
  })))
  assert.deepEqual(study.summarize(rows).byTwenty,['Succession'])
  const challengers=rows.filter(r=>r.version==='Succession'&&r.seed===study.seeds[0])
  challengers.forEach(r=>r.renew.advancedReturns=0)
  assert.deepEqual(study.summarize(rows).repeat,[])
  challengers[0].renew.advancedReturns=1
  challengers[0].tail=11
  assert.deepEqual(study.summarize(rows).repeat,[])
})

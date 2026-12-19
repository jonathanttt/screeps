'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {score,compare,check,windowFor}=require('./rank.cjs')
const {configs}=require('../plan.cjs')
const baseline=require('./baseline.json')

function entry(variant,x,y,gap=0,spent=0){
  const seats=[x,y].map((up,i)=>({side:i?'SE':'NW',up,rate:up/5000,gap,spent}))
  return {variant,config:configs[variant],seats,score:score(seats)}
}
test('four trials cover each pair of factor levels once',()=>{
  const all=Object.values(configs)
  assert.equal(all.length,4)
  for(const [a,b] of [['local','work'],['local','refill'],['work','refill']])
    assert.equal(new Set(all.map(o=>o[a]+'-'+o[b])).size,4)
})
test('a lopsided high mean can lose to a strong weaker seat',()=>{
  const uneven=entry('a',115000,50000),even=entry('b',80000,80000)
  assert.equal(even.score,16)
  assert.equal(uneven.score,13.9)
  assert(compare(uneven,even)>0)
})
test('deterministic tie breaks by gap, total expense and id',()=>{
  const row=(id,gap,spent)=>entry(id,90000,110000,gap,spent)
  const ranking=[row('d',50,1000),row('a',0,1200),row('b',0,1300),row('c',0,1200)].sort(compare)
  assert.deepEqual(ranking.map(o=>o.variant),['a','c','b','d'])
  check({...baseline,winners:['a','c'],ranking})
  assert.throws(()=>check({...baseline,winners:['a','b'],ranking}))
  assert.throws(()=>check({...baseline,winners:['a','c'],ranking:ranking.slice(0,3)}))
  ranking[0].score++
  assert.throws(()=>check({...baseline,winners:['a','c'],ranking}))
})
test('5000 tick window uses 100 complete intervals and ignores special frames',()=>{
  const frames=Array.from({length:101},(_,i)=>{
    const tick=13000+i*50
    const s={tick,upgrades:100+Math.max(0,i-3)*10,spent:300+i*5,harvested:1000+i*20}
    return {tick,scores:[s],rooms:[{piles:[[2,3,100],[11,11,50],[8,8,200]]}]}
  })
  frames.splice(1,0,{tick:13001})
  const r={players:[{room:0}],coords:[[[2,2],[10,10]]],frames}
  assert.deepEqual(windowFor(r,0),{side:'NW',up:970,rate:.194,harvested:2000,spent:500,pile:150,gap:150})
  frames.pop()
  assert.throws(()=>windowFor(r,0))
})
test('historical score and parameters remain verifiable',()=>{
  assert.equal(score(baseline.baseline.seats),15.4782)
  assert.deepEqual(baseline.opening.map(o=>o.rcl4),[12511,12794])
})

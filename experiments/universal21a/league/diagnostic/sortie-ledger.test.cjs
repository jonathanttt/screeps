'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {observe}=require('./sortie-watch.cjs')
const {compare}=require('./sortie-report.cjs')
test('only new specialized units count against the additional budget and attacks use previous actors',()=>{
  const watch=observe()
  const C={ATTACK:'atk',RANGED_ATTACK:'ranged',EVENT_ATTACK:1,BODYPART_COST:{ranged:150,move:50}}
  const row=(name,user,parts,spawning=false)=>({_id:name,name,user,spawning,type:'creep',body:parts.map(type=>({type}))})
  const m={press:{spent:1000,shots:1,miners:1,loaded:0,released:0},
    creeps:{x:{press:true},y:{press:true,target:'R'},z:{role:'intercept'}}}
  const old=row('x',0,['ranged','move']),young=row('y',0,['ranged','move'],true),guard=row('z',0,['ranged','move'],true)
  const worker=row('a',1,['move']),enemy=row('b',2,['atk'])
  const step=(t,all,events=[])=>watch(t,[m],0,all,[JSON.stringify(events)],c=>c.user,C)
  const attack=(objectId,targetId)=>({event:1,objectId,data:{targetId,damage:10}})
  assert.equal(step(0,[old,guard,worker,enemy]).paid,0)
  m.press.spent+=200
  const first=step(1,[young,guard],[attack('x','a'),attack('x','b'),attack('z','a')])
  assert.equal(first.hits,20)
  assert.equal(first.onCivilian,10)
  assert.equal(first.orders.R.cost,200)
  assert.equal(step(2,[young]).born,1)
  assert.equal(step(3,[]).paid,200)
  m.press.spent+=200
  m.press.last=4
  const deferred=step(4,[guard])
  assert.equal(deferred.intentCost,400)
  assert.equal(deferred.paid,200)
  assert.equal(deferred.mismatches[0].actual[0].name,'z')
})
test('measure change from both controls, keep repeat spread separate',()=>{
  const row=(arm,n)=>({arm,gap:n*2,self:{up:n,net:n,delivered:n,lost:0,army:10,spawn:30}})
  const rows=[row('ClearLong',2),row('Stand',10)]
  assert.deepEqual(compare(rows),[])
  const [difference]=compare([...rows,row('Again',6)])
  assert.deepEqual(difference.up,{change:6,spread:4})
  assert.deepEqual(difference.gap,{change:12,spread:8})
})
test('the energy ledger bridges receipts and upgrades without charging losses twice',()=>{
  const {games}=require('./rivalry-results.json')
  for(const g of games)for(const s of g.outcomes){
    const x=s.bridge
    assert.equal(x.local+s.delivered-x.truck-s.military-x.rest-x.other,s.net)
    assert.equal(s.net-x.gap,x.upgrades)
  }
})

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {select}=require('./berth.cjs'),{fill,observer}=require('./tap.cjs')
const {build}=require('./pursuit.cjs')
test('a shared miner spends only cargo needed and only on successful transfer',()=>{
  const sp={},m={store:{energy:23},pos:{isNearTo:t=>t===sp},transfer:(t,r,n)=>{assert.equal(t,sp);assert.equal(r,'energy');assert.equal(n,12);return 0}}
  assert.equal(fill(m,sp,15,12,'energy',0),12)
  assert.equal(fill(m,sp,12,31,'energy',0),12)
  assert.equal(fill(m,sp,0,12,'energy',0),0)
  assert.equal(fill(m,{},12,12,'energy',0),0)
  m.transfer=()=>-8
  assert.equal(fill(m,sp,12,12,'energy',0),0)
})
test('placement never needs hidden world fields and respects occupied tiles',()=>{
  const fallback=[25,25]
  const view={terrain:'0'.repeat(2500),controller:[24,37],sources:[[11,11],[39,30]]}
  const pick=select(new Proxy(view,{get:(o,k)=>{assert(['terrain','controller','sources','occupied'].includes(k));return o[k]}}),fallback)
  assert(pick.best.direct>0)
  assert.notDeepEqual(select({...view,occupied:[pick.best.pos]},fallback).best.pos,pick.best.pos)
  assert.equal(select({...view,terrain:'1'.repeat(2500)},fallback).best,null)
})
test('two fixed rooms, opponents and Dry remain unchanged except for the chosen site and Tap logistics',()=>{
  for(const i of [3,4]){
    const a=build(i,'Dry'),b=build(i,'Berth'),c=build(i,'Tap'),s=a.job.seat
    for(const g of [b,c]){
      assert.deepEqual(g.job,require('./pursuit-'+g.job.variant+'-lock.json').find(j=>j.index===i))
      assert.deepEqual({...g.r.world,spawns:a.r.world.spawns},a.r.world)
      assert.deepEqual(g.r.players[s].spawn,g.job.site.best.pos)
      assert.equal(g.job.site.best.mines[0],1)
      for(const p of a.job.roles.slice(0,3)){
        assert.deepEqual(a.r.players[p],g.r.players[p])
        assert.deepEqual(a.r.modules[p],g.r.modules[p])
        assert.deepEqual(g.r.world.spawns[p],a.r.world.spawns[p])
      }
    }
    assert.deepEqual(b.job.site,c.job.site)
    assert.deepEqual(b.r.modules[s],a.r.modules[s])
    assert.deepEqual(Object.keys(c.r.modules[s]).filter(k=>c.r.modules[s][k]!==b.r.modules[s][k]).sort(),['he_u18adaptive','tap','u18adaptive'])
  }
})
test('attribution uses pre-move mine position and settled transfer to our spawn only',()=>{
  const sp={_id:'s',type:'spawn',room:'here',x:8,y:9}
  const m={_id:'m',type:'creep',room:'here',x:9,y:9,name:'miner'}
  const check=observer({seat:0,ticks:2,home:'here',site:{best:{pos:[8,9]}}},{players:[{room:0}],world:{coords:[[[10,9]]]}})
  const ctx={owner:()=>0,mem:[{creeps:{miner:{role:'m'}}}],C:{EVENT_TRANSFER:12},result:{}}
  check({...ctx,all:[sp,m],tick:1,logs:[]})
  const e=(targetId,objectId)=>({event:12,objectId,data:{targetId,resourceType:'energy',amount:10}})
  check({...ctx,all:[sp],tick:2,logs:[JSON.stringify([e('s','m'),e('s','car'),e('ext','m')])]})
  assert.equal(ctx.result.berth.shared,10)
  assert.equal(ctx.result.berth.all,20)
})

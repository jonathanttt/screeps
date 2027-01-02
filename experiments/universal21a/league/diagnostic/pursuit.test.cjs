'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const press=require('./press-policy.js'),cut=require('./cut-policy.js'),relay=require('./relay-policy.js')
const {build}=require('./pursuit.cjs'),{arms,worst}=require('./pursuit-report.cjs')
test('owned rooms with safe mode or towers cannot be selected',()=>{
  const book={a:{protected:true,seen:10},b:{protected:false,seen:10,ordered:-800,workers:3,attempts:0,level:1}}
  assert.equal(press.pick(book,20,new Set(),()=>1),'b')
  assert.equal(press.pick(book,20,new Set(['b']),()=>1),undefined)
  assert.equal(press.pick(book,1020,new Set(),()=>1),undefined)
  assert.equal(press.pick({a:book.a},20,new Set(),()=>1),undefined)
})
test('empty cars and armed scouts never count as economic demand',()=>{
  assert.equal(cut.signal(0,0,0,0),0)
  assert.equal(cut.signal(2,100,0,1),0)
  assert.equal(cut.signal(0,69,0,0),0)
  assert(cut.signal(0,100,0,0)>0)
  assert(cut.signal(2,0,0,0)>0)
})
test('no neutral raids on protected, defended, stale, locked or already covered routes',()=>{
  const a={protected:false,seen:1,until:0,guards:0,samples:1,value:360}
  assert.equal(cut.pick({a},2,new Set(),()=>1),'a')
  for(const extra of [{protected:true},{until:10},{guards:2},{seen:-170}])
    assert.equal(cut.pick({a:{...a,...extra}},2,new Set(),()=>1),null)
  assert.equal(cut.pick({a},2,new Set(['a']),()=>1),null)
})
test('second truck needs receipts, spare home capacity and round-trip profit',()=>{
  const q={safe:true,cycle:96,cars:2,local:8,charge:300,gain:500,adjacent:true,contested:false,miners:1,
    capacity:150,received:100,age:0,pending:0,trucks:1,work:2,payload:150}
  assert.equal(relay.quote(q),2)
  assert.equal(relay.quote({...q,capacity:0,received:0}),1)
  for(const patch of [{miners:0},{local:7},{capacity:360},{safe:false},{age:280},{received:99},
    {trucks:2},{cycle:171},{cycle:170,charge:400},{pending:1},{contested:true},{cars:1},{charge:450},{adjacent:false},{gain:0}])
    assert.equal(relay.quote({...q,...patch}),0)
})
test('only an eligible order on the matching line moves up',()=>{
  const bids=['m','rc','rc'].map((role,i)=>({role,reason:'scale',line:i===1?'b':'a',rank:1,gain:100}))
  relay.offer(bids,{id:'a',priority:2})
  assert.deepEqual(bids.map(x=>x.rank),[1,1,551])
})
test('Clear changes only the retired-miner logic and retains all four-player seeds and seats',()=>{
  const p=require('./pursuit.cjs')
  const prior=require('./pursuit-Long-lock.json')
  const cases=p.plan('Clear')
  assert.equal(cases.length,prior.length)
  for(const j of cases){
    const r=prior.find(x=>x.index===j.index)
    require('./greed-report.cjs').paired(r,j)
    assert.deepEqual(r.normalized.slice(0,3),j.normalized.slice(0,3))
    assert.equal(j.ticks,20000)
  }
})
test('the three historical losses and the same opponents are preserved',()=>{
  assert.deepEqual(worst,[1,3,4])
  const ref=require('./anchor-lock.json')
  for(const arm of arms.slice(1)){
    const rows=require('./pursuit-'+arm+'-lock.json')
    assert.equal(rows.length,8)
    assert.equal(new Set(rows.map(r=>r.normalized[3])).size,1)
    for(const j of rows){
      assert.deepEqual(j.normalized.slice(0,3),ref[j.index].normalized.slice(0,3))
      assert.deepEqual(j.roles,ref[j.index].roles)
      assert.equal(j.terrain,ref[j.index].terrain)
    }
    const {r,job}=build(1,arm)
    assert.deepEqual(job,rows[0])
    const mods=r.modules[job.seat]
    assert.equal(!!mods.press,arm!=='Relay')
    for(const k of ['u18remote','he_u18remote'])assert.equal(mods[k].includes("require('relay').quote"),['Relay','Advance','Repeat'].includes(arm))
  }
})

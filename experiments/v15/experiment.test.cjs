'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {sustained,stock}=require('./score.cjs')
const {prepare,seeds}=require('./plan.cjs')
const {setOutage}=require('./outage.cjs')
function windows(qty){
  let returned=123456
  const frames=[]
  for(let tick=45000;tick<=70000;tick+=1000){
    if(tick>45000)returned+=qty[(tick-46000)/1000]||0
    frames.push({tick,scores:[{returned}]})
  }
  return {frames}
}
test('One large delivery cannot certify production',()=>{
  assert.equal(sustained(windows([10000,8999,9000,9000]),0,10),4000)
  assert.equal(sustained(windows([20000,2000]),0,10),null)
  assert.equal(sustained(windows([9000,9000]),0,10),2000)
  assert.equal(sustained(windows([9000,9000]),0,0),null)
})
test('Do not double count receipts or ground stock',()=>{
  assert.equal(stock({warehouse:500,stored:300,bank:100,carried:34,returned:5000,harvested:100000,piles:100}),934)
})
test('World, spawn, path and V14b control must be identical',()=>{
  for(const seed of seeds){
    const a=prepare(seed,'open','v14b'),b=prepare(seed,'open','v15')
    assert.deepEqual(a,require('../v14/plan.cjs').prepare(seed,'open','v14b'))
    assert.deepEqual(a.world,b.world);assert.deepEqual(a.players,b.players)
    for(const bot of b.modules){
      for(const key of ['budget','evac','adaptive','infra','scale'])new Function(bot[key])
      assert(!/35001|45001|269994|906579/.test(bot.budget+bot.evac))
    }
  }
})
test('Only remote sources go offline and resume at their then-current capacity',async()=>{
  const sources=[1,2,3,4,5,6].map(i=>({_id:i,x:i,y:i,room:i<3?'a':i<5?'b':'c',energy:14,energyCapacity:1500}))
  const flags=new Map()
  const db={
    'rooms.objects':{find:q=>sources.filter(s=>s.room===q.room),update:(q,m)=>Object.assign(sources.find(s=>s._id===q._id),m.$set)},
    'rooms.flags':{insert:q=>flags.set(q.user,q),find:q=>flags.has(q.user)?[flags.get(q.user)]:[],removeWhere:q=>flags.delete(q.user)}
  }
  const set=b=>setOutage(db,['a','b','c'],[{target:1},{target:2}],[{id:1},{id:2}],45000,b)
  await set(true)
  assert.equal(flags.size,2)
  assert.deepEqual(sources.map(s=>s.energy),[14,14,0,0,0,0])
  sources[2].energyCapacity=3000
  await set(false)
  assert.equal(flags.size,0)
  assert.deepEqual(sources.map(s=>s.energy),[14,14,3000,1500,1500,1500])
})

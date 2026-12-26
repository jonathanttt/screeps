'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {standings,schedule,pair,validate}=require('../publish.cjs')
function match(group,scores){
  const entry={group,a:'A',b:'O'}
  if(scores){
    const rows=scores.map((score,i)=>({version:['A','O','Counter+'][i],score,
      military:100,storage:10,upgrades:5,tailIncome:2,losses:1,delivered:300}))
    entry.result={rows,gap:scores[0]-scores[1],aheadCounter:scores[0]>scores[2]}
  }
  return entry
}
test('Only completed pairs contribute and neither partial results nor training confer qualification',()=>{
  const win=[3,1,2]
  const [train,first]=standings([match('train',win),match('round1',win),match('round1',win),match('round1')])
  assert.equal(train.qualified,null)
  assert.equal(first.qualified,null)
  assert.equal(first.played,2)
  assert.equal(first.data.wins,2)
  assert.equal(first.data.rows[0].score,3)
})
test('Majority and mean score are both required, Counter+ can stop the challenger',()=>{
  const record=last=>standings([[5,1,3],[7,5,1],last].map(scores=>match('round1',scores)))[0]
  const close=record([1,0,3])
  assert.equal(close.qualified,true)
  assert.equal(close.data.duelWins,3)
  assert.equal(close.data.wins,2)
  assert.equal(close.data.margin,2/3)
  assert.equal(record([1,0,100]).qualified,false)
})
test('Locked schedule excludes smoke and never publishes empty pairs as games',()=>{
  for(const row of schedule()){
    assert(row.ticks>=10000)
    assert.notEqual(row.seed,395811771)
    const {entry,bytes}=pair(row,[null,null])
    assert.equal(bytes,undefined)
    assert.equal(entry.result,undefined)
    assert.equal(entry.file,undefined)
    assert.deepEqual(entry.progress,[{tick:0,done:false},{tick:0,done:false}])
  }
})
test('Incomplete and altered snapshots are rejected',()=>{
  const r={a:'A',b:'O',seed:10,rotation:1,ticks:10000,leg:0,normalized:['a','o','c']}
  const d={engine:'4.4.3',complete:false,seed:10,rotation:1,variant:'A-vs-O-leg0',
    roles:[0,2,1],league:{leg:0,roles:[0,2,1],normalized:r.normalized},
    players:[{version:'A'},{version:'Counter+'},{version:'O'}],
    limit:10000,recorded:50,frames:[{tick:1},{tick:50}]}
  assert.equal(validate(r,d,false),d)
  assert.throws(()=>validate(r,d,true))
  assert.throws(()=>validate(r,{...d,recorded:500},false))
  assert.throws(()=>validate({...r,normalized:['b','o','c']},d,false))
})

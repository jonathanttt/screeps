'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {tasks}=require('./queue.cjs')
const {observe}=require('./engine/run.cjs')
test('disjoint queues preserve every frozen candidate and both training seats',()=>{
  const all=tasks(new Set(['V22-280200042-0-70000']))
  assert.equal(all.length,46)
  assert.equal(new Set(all.map(r=>r.dest)).size,46)
  assert.equal(all.filter(r=>r.reserved).length,1)
  for(const r of all){
    const a=r.args(39900)
    if(r.env) {
      assert.equal(a[5],10000)
      assert.equal(JSON.parse(r.env.LEAGUE_LOCK).length,3)
    }else{
      assert.equal(a[1],70000)
      assert.match(a[5],/^[0-9a-f]{64}$/)
    }
  }
})
test('hiring observer records reduced WORK targets, never infers energy savings',()=>{
  const log=observe({roles:[2,0,1]}),switchI={}
  for(const [tick,policy] of [[1,{}],[2,{baseline:12,adjusted:12}],[50,{baseline:17,adjusted:14}]]){
    const mem=[{},{},{v13eStatus:{economy:{seatBudget:policy}}}]
    log({tick,mem,all:[],result:{limit:10000},switchI})
  }
  assert.equal(switchI.league[0].hiring,undefined)
  assert.deepEqual(switchI.league[2].hiring,{sampled:3,evaluated:2,tightened:1,maximum:3,first:50})
})

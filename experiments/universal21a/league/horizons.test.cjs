'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {winner,summarize}=require('./horizons.cjs')
const seq=(...samples)=>samples.map(row=>row.map(score=>({score,forecast:-score})))
test('ignore final ties and score by consistent policy rather than the start seat',()=>{
  const trials=[[seq([10,9,8],[30,20,10]),seq([1,11,8],[25,24,20])],
                [seq([10,8,6],[50,50,40])]]
  const result=summarize(trials,[1000,2000])
  assert.deepEqual(result,[{tick:1000,score:0,forecast:1,survived:0,n:1}])
  assert.equal(winner([{score:4},{score:4}],'score'),-1)
})
test('a runner-up that later overtakes the leader survives a top-two screen',()=>{
  const result=summarize([[seq([8,9,4],[30,25,20])]], [20000,70000])
  assert.deepEqual(result,[{tick:20000,score:0,forecast:0,survived:1,n:1}])
})

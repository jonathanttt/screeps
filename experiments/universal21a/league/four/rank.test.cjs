'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {summarize}=require('./rank.cjs')
const {monitor}=require('../engine/combat.cjs')
const {pilot,smoke,challenge,defend}=require('./draw.json')
test('four seats, no overlapping seed across test series',()=>{
  const seeds=[smoke,...pilot,...challenge,...defend]
  assert.equal(new Set(seeds).size,14)
  assert.equal(challenge.length,8)
  assert.equal(defend.length,4)
  const step=monitor(4)
  assert.equal(step({all:[],logs:[]}).length,4)
})
test('ties are not wins, an average lead can hide a bad matchup',()=>{
  const row=(scores)=>scores.map((score,i)=>({version:String(i),score,tail:0,delivered:1,military:2,losses:0,upgrades:1,liquid:0,storage:0}))
  const results=summarize([row([99,10,10,9]),row([12,10,12,8]),row([1,20,8,9]),row([15,10,8,9])])
  assert.equal(results[0].wins,2)
  assert.equal(results[0].worst,-19)
  assert.equal(results[0].score,31.75)
  assert.equal(results[1].wins,1)
})

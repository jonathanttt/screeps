'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {plan,verdict}=require('./final.cjs')
const {seeds}=require('./holdout-draw.json')
const first=require('./generation0.json'),history=require('./scores0.json')
test('Blind draw preserves all four fingerprints and visits every seat',()=>{
  const data=plan(first,history.table)
  assert.equal(data.candidate.name,'Climb')
  assert.equal(data.jobs.length,8)
  assert.deepEqual([...new Set(data.jobs.map(r=>r.seed))],seeds)
  for(const r of data.jobs){
    assert.deepEqual(r.versions,['Climb','E','B','C'])
    assert.equal(r.normalized[0],first.jobs[0].normalized[1])
    assert.equal(r.normalized[1],first.jobs[0].normalized[3])
    assert.equal(r.ticks,20000)
  }
})
test('Requires separate wins on both unseen maps, ties and missing rotations fail',()=>{
  const games=seeds.flatMap(seed=>history.games.map(g=>({...structuredClone(g),seed})))
  assert.equal(verdict(games,'Climb').repeat,true)
  assert.throws(()=>verdict(games.slice(1),'Climb'))
  for(const g of games.slice(4))g.sides[0].score=g.sides[1].score
  assert.equal(verdict(games,'Climb').repeat,false)
  for(const g of games.slice(4))g.sides[0].score+=1
  assert.equal(verdict(games,'Climb').repeat,false)
})

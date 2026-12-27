'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {sample,compare}=require('./repeat.cjs')

function frame(tick){
  return {tick,scores:[{harvest:9},{harvest:8,remoteHarvest:4,upgrades:2}],
    flow:[{delivered:0},{delivered:3,harvested:4}],creeps:[[0,1],[1,0],[1,0]],
    structures:[[1,3],[2,4]],holders:[1,0],cost:[0,1],ledger:[2,1],account:{a:0,b:1}}
}
const replay=frames=>sample({league:{roles:[1,0]},recorded:frames.at(-1).tick,frames})

test('Object order and entity order do not mask changed tuples or seat indices',()=>{
  const a=[1,50,100,150].map(frame),b=structuredClone(a)
  b[0].account={b:1,a:0}
  b[1].creeps.reverse()
  b[1].structures.reverse()
  b[2].holders.reverse()
  b[3].creeps[2]=[0,1]
  const d=compare(replay(a),replay(b))
  assert.deepEqual(d.firstOrderOnly,{tick:50,fields:['creeps','structures']})
  assert.deepEqual(d.firstDifference,{tick:100,fields:['holders']})
  assert.equal(d.firstEntity.tick,150)
  assert.equal(d.firstCandidate,null)
  assert.deepEqual(b[1].structures,[[2,4],[1,3]])
})
test('Align partial replays by tick and separate rival changes from candidate totals',()=>{
  const a=[1,50,100,150,200,250,300,350,400,450,500,550,600,650,700,750].map(frame)
  const b=structuredClone(a.slice(0,-1))
  b.splice(1,1)
  b[1].scores[0].harvest++
  b.at(-1).scores[1].remoteHarvest--
  const partial=replay(b),d=compare(replay(a),partial)
  assert.deepEqual(partial.summary.missing,[50])
  assert.deepEqual(partial.summary.at[700],{harvest:8,remoteHarvest:3,delivered:3,upgrades:2})
  assert.equal(partial.summary.at[1000],null)
  assert.equal(partial.summary.at[10000],null)
  assert.equal(d.compared,14)
  assert.equal(d.through,700)
  assert.deepEqual(d.firstDifference,{tick:100,fields:['scores']})
  assert.equal(d.firstCandidate.tick,700)
  assert.equal(d.firstRemoteHarvest.seat,1)
  assert.deepEqual(d.firstRemoteHarvest.right,{remoteHarvest:3,flowHarvested:4})
  assert.equal(compare(partial,sample(null)),null)
})
test('An order-only change leaves all observed states equivalent',()=>{
  const a=frame(1),b=frame(1)
  b.creeps.reverse()
  const d=compare(replay([a]),replay([b]))
  assert.equal(d.firstOrderOnly.tick,1)
  assert.equal(d.firstDifference,null)
  assert.equal(d.firstEntity,null)
})

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {pilot}=require('./frontier-pilot.cjs')
const {board}=require('../v9/grid.cjs')
test('41019 static terrain: load on a walkable tile, keep all upstream costs',()=>{
  const r=pilot(),w=board(41019)
  assert.match(r.model,/synthetic/)
  assert.deepEqual(r.legs.map(l=>l.name),['W2N3','W2N2'])
  assert.deepEqual(r.legs.map(l=>l.total),[52,87])
  assert.deepEqual(r.legs.map(l=>l.trucks),[4,7])
  assert.deepEqual(r.legs[1].from,r.legs[0].loading)
  for(const l of r.legs){
    const [x,y]=l.loading,[a,b]=w.coords[l.room][l.mine]
    assert.equal(Math.max(Math.abs(a-x),Math.abs(b-y)),1)
    assert.notEqual(w.terrain[l.room][x+50*y],'1')
  }
})
test('require two profitable observations and recall the entire weak subtree',()=>{
  const {windows,remaining}=pilot()
  assert.deepEqual(windows.map(v=>v.action),['pilot','supply','pilot','supply','supply','recall'])
  assert.equal(windows[4].net,-600)
  assert.deepEqual(windows[5].rooms,[1,4])
  assert.deepEqual(remaining,[0])
})
test('expansion respects shared fleet, upstream spare and energy reserve',()=>{
  for(const budget of [{trucks:10},{throughput:9},{energy:4899}]){
    assert.equal(pilot(41019,budget).legs.length,1)
  }
  assert.equal(pilot(41019,{trucks:11,throughput:10,energy:4900}).legs.length,2)
  assert.equal(pilot(41019,{interference:1}).legs.length,0)
})

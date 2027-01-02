'use strict'
const {finish}=require('./shuttle.cjs'),{region}=require('./home-meter.cjs')
const test=require('node:test'),assert=require('node:assert/strict')
test('a loaded local truck completes the last leg unless the home roster is at risk',()=>{
  assert(finish(2,20,10,false,2,100))
  for(const x of [[1,20,10,false,2,100],[2,20,16,false,2,100],[2,20,10,true,2,100],
    [2,20,10,false,0,100],[2,20,10,false,2,0],[2,20,Infinity,false,2,100],[2,6,1,false,2,100]])
    assert(!finish(...x))
})
test('assign a ground pile only once, even when the controller overlaps a source',()=>{
  const tag=(x,y)=>region({x,y},[[2,2],[12,12]],[14,15])
  assert.equal(tag(13,13),'mine')
  assert.equal(tag(15,16),'ctrl')
  assert.equal(tag(5,6),'other')
})

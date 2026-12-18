'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {advise}=require('./guard.js')
const row={open:true,base:14,regular:9,expanded:20,samples:232,queue:232,upgraders:5,pending:false}

test('a closed mine cannot trigger a new crew',()=>{
  assert.deepEqual(advise({...row,open:false,upgraders:0}),{goal:0,reason:'closed'})
})
test('no permanent rollout based on an isolated queue or on a seed',()=>{
  assert.deepEqual(advise({...row,samples:119,queue:119}),{goal:20,reason:'unchanged'})
  assert.deepEqual(advise({...row,queue:5}),{goal:20,reason:'unchanged'})
  assert.deepEqual(advise({...row,regular:18}),{goal:20,reason:'unchanged'})
  assert.deepEqual(advise(row),{goal:14,reason:'queue'})
})
test('do not override a reduction when the line has no backlog relief',()=>{
  assert.deepEqual(advise({...row,expanded:9}),{goal:9,reason:'unchanged'})
})
test('a missing upgrader is different from an empty-handed upgrader',()=>{
  assert.deepEqual(advise({...row,upgraders:0}),{goal:9,reason:'staff'})
  assert.deepEqual(advise({...row,upgraders:0,pending:true}),{goal:9,reason:'replacing'})
  assert.deepEqual(advise({...row,upgraders:0,regular:20}),{goal:14,reason:'staff'})
})

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {dispatch, reserve, pilotMargin, gain} = require('./roi.js')
const lines = [{i:2,weight:22,delivery:30}, {i:3,weight:52,delivery:84}]
const sp = {room:{name:'home'}}
function start() {
  global.Game = {time:1}
  global.Memory = {}
  global.RESOURCE_ENERGY = 'energy'
  global.BODYPART_COST = {move:50,carry:50,claim:600,work:100}
  dispatch(12, lines, [], sp)
}
function truck(energy, field=2) {
  return {
    memory:{role:'c',field},
    body:[{type:'carry'},{type:'move'}],
    room:{name:'home'},store:{energy}
  }
}
test('source opening preserves blocked flags and negative-margin rejection', () => {
  start()
  assert.ok(pilotMargin(lines[0]) > pilotMargin(lines[1]))
  assert.ok(pilotMargin({delivery:400,weight:350}) < 0)
  assert.equal(Memory.roi.mask, 4)
  Game.time = 301
  assert.equal(dispatch(12,lines,[],sp),12)
  assert.equal(dispatch(0,lines,[],sp),0)
})
test('unloading, not entering the room, starts the second distant line', () => {
  start()
  const t = truck(50)
  assert.equal(dispatch(12,lines,[t],sp),4)
  Game.time++
  assert.equal(dispatch(12,lines,[t],sp),4)
  assert.equal(Memory.roi.returned,0)
  assert.equal(Memory.roi.fleet,100)
  Game.time++
  t.store.energy = 0
  assert.equal(dispatch(12,lines,[t],sp),12)
  assert.equal(Memory.roi.net,-50)
  assert.equal(Memory.roi.sources[2].returned,50)
})
test('same-field relay is not a delivery until the second truck unloads', () => {
  start()
  const crew = [truck(50),truck(0)]
  dispatch(12,lines,crew,sp)
  Game.time++
  crew[0].store.energy = 0
  crew[1].store.energy = 50
  dispatch(12,lines,crew,sp)
  assert.equal(Memory.roi.returned,0)
  Game.time++
  crew[1].store.energy = 0
  dispatch(12,lines,crew,sp)
  assert.equal(Memory.roi.returned,50)
})
test('claims require actual receipts and measured income above CLAIM cost', () => {
  start()
  const line = Memory.roi.sources[2]
  assert.equal(reserve(lines,[],60,false,0),false)
  Game.time = 1600
  Object.assign(line,{returned:105,last:1599})
  assert.equal(reserve(lines,[],60,false,0),false)
  line.returned = 8000
  assert.ok(gain(lines[0],line,60,false,0,1600) > 650)
  assert.equal(reserve(lines,[],60,false,0),true)
  assert.equal(reserve(lines,[],60,true,500),false)
  assert.equal(reserve(lines,[],60,true,80),true)
  Game.time = 2300
  assert.equal(reserve(lines,[],60,false,0),false)
})
test('reserve creep purchase debits exactly once and ignores home units', () => {
  start()
  const a = {memory:{role:'v'},body:[{type:'claim'},{type:'move'}]}
  dispatch(12,lines,[truck(50,1)],sp)
  reserve(lines,[a],60,true,500)
  Game.time++
  reserve(lines,[a],60,true,499)
  assert.equal(Memory.roi.net,-650)
  assert.equal(Memory.roi.bookings,1)
})

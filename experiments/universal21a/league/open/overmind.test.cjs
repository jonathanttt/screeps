'use strict'
const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict')
const {filename,source,fits,place,decode,load}=require('./overmind.cjs')
test('guest integrity is checked before decoding',()=>{
  assert.throws(()=>decode(Buffer.from('not a release')))
  assert.throws(()=>decode(Buffer.alloc(source.bytes)))
})
test('guest site is east of the anchor, avoiding the border and leaving triangular corners clearable',()=>{
  const floor=Array(2500).fill('0')
  assert(fits(floor,24,20))
  assert(!fits(floor,10,20))
  assert(!fits(floor,24,6))
  assert(!fits(floor,47,22))
  floor[26*50+23]='1'
  assert(fits(floor,24,20))
  floor[26*50+22]='1'
  assert(!fits(floor,24,20))
})
test('place selects deterministically, rejects a room without space',()=>{
  const w={terrain:['0'.repeat(2500)],coords:[[[15,15],[35,35]]],controllers:[[12,30]]}
  assert.deepEqual(place(w,0),place(w,0))
  w.terrain[0]='1'.repeat(2500)
  assert.throws(()=>place(w,0),/bunker/)
})
test('a pinned pair alone never qualifies the guest for a match',()=>{
 const p=require('./overmind-pair.json')[0]
 const {validateProbe}=require('./duel.cjs')
 const check={source,initialMemory:p.initialMemory,home:p.homes[1],seed:p.seed,engine:p.engine,site:{spawn:p.spawns[1]},limit:1000,tick:1000,
   errors:0,ready:true,cpu:{complete:true},first:{spawn:1,harvest:40,transfer:60,upgrade:105}}
 validateProbe(check,p)
 for(const change of [{errors:1},{initialMemory:{}},{first:{}},{tick:999},{cpu:{complete:false}},{site:{spawn:[5,5]}},{ready:false}]){
   assert.throws(()=>validateProbe({...check,...change},p))
 }
})
test('both legs are checked before any public calibration is scheduled',()=>{
 const tasks=require('./challenge.cjs').tasks()
 assert.deepEqual(tasks.map(q=>q.args),[[0],[1]])
 assert.notEqual(tasks[0].done,tasks[1].done)
})
test('optional local release is read as opaque game data',{skip:!fs.existsSync(filename)},()=>{
 const up=load()
 assert.equal(typeof up.modules.main,'string')
 assert.equal(Buffer.byteLength(up.modules.main),source.bytes)
})

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {contrast,signTest,objective,aggregate}=require('./report.cjs')
const {match}=require('./match.cjs')
const base=require('../l/match.cjs')
const maps=require('../l/protocol.json').maps
const game=(c,b,v=100)=>({Counter:{score:c},Block:{score:b},V10:{score:v}})
test('Pure seat bias cancels, real strategy difference survives even on split maps',()=>{
 assert.equal(contrast([game(130,100),game(100,130)]).effect,0)
 assert.deepEqual(contrast([game(140,100),game(110,130)]),{effect:10,seat:30,atOriginalCounter:10,atOriginalBlock:10})
 assert.equal(contrast([game(110,130),game(140,100)]).effect,10)
})
test('Strict opponent victory with inclusive V10 threshold and exact sign test',()=>{
 assert(objective(game(120,119.5),'Counter'))
 assert(!objective(game(120,120),'Counter'))
 assert(!objective(game(119.5,60),'Counter'))
 assert.equal(signTest([0,0]),1)
 assert.equal(signTest([1,1,1,1,1,0]),.0625)
 assert.equal(signTest([1,1,1,1,-1,0]),.375)
})
test('Player wins, 20% target and early ranking errors use different denominators',()=>{
 const e=[game(92,93),game(110,120)],a=[game(150,120),game(125,122)],b=[game(122,130),game(102,75)]
 const z=aggregate([a,b].map(g=>({rows:{6000:e,10000:g,15000:g,20000:g}})))
 assert.equal(z.Counter.sweep,1)
 assert.equal(z.Counter.passBoth,1)
 assert.equal(z.Counter.pass,2)
 assert.equal(z.Counter.lead20,3)
 assert.equal(z.Counter.win,3)
 assert.equal(z.stages[0].falseDrops,2)
 assert.equal(z.stages[0].rawFlips,3)
 assert.equal(z.stages[3].flips,0)
})
test('Only military modules change. All 20 boards, V10, home slots, accounts and routes fixed',()=>{
 for(const {seed,rotation:i,starts,programs} of maps){
  const r=match(seed,i,'M'),ref=base.match(seed,i,'L')
  assert.deepEqual(r.world,ref.world)
  assert.deepEqual(ref.players.map(p=>p.hash),programs)
  assert.deepEqual(ref.players.map(p=>[p.version,p.room,p.spawn]),starts)
  assert.deepEqual(r.players.map(p=>[p.room,p.spawn]),starts.map(x=>x.slice(1)))
  for(const [k,m] of r.modules.entries()){
   assert.equal(base.hash(m),r.players[k].hash)
   if(ref.players[k].version==='V10')assert.deepEqual(m,ref.modules[k])
   else {
     const swap=k===r.candidate?ref.candidate:r.candidate
     assert.deepEqual(m,{...ref.modules[k],block:ref.modules[swap].block})
     assert.equal(r.players[k].version,ref.players[swap].version)
   }
  }
 }
})

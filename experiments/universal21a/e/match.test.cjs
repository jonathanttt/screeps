'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {match,seeds}=require('./match.cjs')
const changes=(a,b)=>Object.keys({...a,...b}).filter(k=>a[k]!==b[k]).sort()
test('nine seats keep the exact D outpost and opponent modules',()=>{
 for(const seed of seeds)for(let i=0;i<3;i++){
   const d=match(seed,i,'D'),e=match(seed,i,'E')
   assert.equal(d.remoteHash,e.remoteHash)
   assert.deepEqual(d.players.map(p=>[p.room,...p.spawn]),e.players.map(p=>[p.room,...p.spawn]))
   for(const [k,m] of d.modules.entries())
     assert.deepEqual(changes(m,e.modules[k]),k===d.candidate?['u16scale','u18adaptive']:[])
 }
})
test('patrol controls keep the same attackers, while the V10 arm retargets only the patrol',()=>{
 for(const [i,s] of seeds.entries()){
   const [p,r,t]=[...'PRT'].map(v=>match(s,i,v))
   assert.equal(p.victim,r.victim)
   assert.equal(p.victim,p.candidate)
   assert.equal(t.players[t.victim].version,'V10')
   for(const [k,m] of p.modules.entries()){
     assert.deepEqual(changes(m,r.modules[k]),k===p.candidate?['u18remote']:[])
     assert.deepEqual(changes(m,t.modules[k]),p.players[k].version==='V18.C'?['main']:[])
   }
   assert.equal(p.remoteHash,t.remoteHash)
   assert.notEqual(p.remoteHash,r.remoteHash)
 }
})

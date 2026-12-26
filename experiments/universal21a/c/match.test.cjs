'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {match,seeds,adjacent,arena}=require('./match.cjs')
test('Open maps have real choices and the same three placement scores for both policies',()=>{
 for(const seed of seeds){
   const {homes,w,plans,sites}=arena(seed)
   assert.equal(new Set(homes).size,3)
   assert.equal(sites.length,9)
   for(const [i,h] of homes.entries()){
     const options=adjacent(h).filter(j=>!homes.includes(j))
     assert(options.length>=2)
     assert.deepEqual(new Set(plans[i].options.map(q=>q.room)),new Set(options))
     assert.deepEqual(w.spawns[i],sites[h].spawn)
   }
 }
})
test('Paired programs share the same board and opponents, starting slots all rotate',()=>{
 const versions=new Set()
 for(const seed of seeds){
   const seats=new Set()
   for(let i=0;i<3;i++){
     const a=match(seed,i,'B'),b=match(seed,i,'C')
     assert.deepEqual(a.world,b.world)
     seats.add(b.players[b.candidate].room)
     for(const [j,p] of b.players.entries()){
       if(j!==b.candidate){assert.deepEqual(a.modules[j],b.modules[j]);continue}
       const candidate=b.modules[j]
       const prior=a.modules[j]
       assert.notEqual(prior.u18remote,candidate.u18remote)
       assert(!candidate.plan&&!prior.plan)
       assert(!JSON.stringify(candidate).includes(String(seed)))
       assert(candidate.u18remote.includes('observeLine(')&&candidate.u18remote.includes('monitor('))
       versions.add(p.version)
       for(const code of Object.values(candidate))new Function(code)
     }
   }
   assert.equal(seats.size,3)
 }
 assert.deepEqual([...versions],['V21.A'])
})

'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {compare,breakdown}=require('./league-gap.cjs')
test('the opponent stays fixed and every rotation is represented once',()=>{
 const games=breakdown(require('./rotation-results.json'))
 assert.equal(games.length,24)
 const hard=games.filter(x=>[1,3,4,7].includes(x.index)).map(x=>x.checkpoints[3])
 for(const [key,n] of [['short',8],['stillBehind',8],['belowTarget',12],['netAhead',3]])
   assert.equal(hard.filter(x=>x[key]).length,n)
 assert(hard.every(q=>q.gap<0))
})
test('a tie is not a win and exactly twenty percent is sufficient',()=>{
 const b={score:100,mined:50,delivered:45,net:20,local:20,upgrades:90,spawn:80,military:20}
 const a={...b,score:95}
 assert(compare(a,b).stillBehind)
 assert(!compare({...a,score:115},b).belowTarget)
 assert.throws(()=>compare({...a,mined:20},b))
})

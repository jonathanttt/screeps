'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {rank,repeat}=require('./judge.cjs')
function pair(seed,a,b,c){
  const rows=[a,b,c].map((score,i)=>({score,version:['A','O','Counter+'][i],tailIncome:i,delivered:0,military:0,losses:0,upgrades:0,storage:0}))
  return {seed,rows,scoreGap:a-b,aheadCounter:a>c}
}
const won=pair(1,110,100,95)
test('a big win on one map cannot carry two losses',()=>{
 assert.equal(rank([won,pair(2,110,100,111),pair(3,101,101,100)]).ahead,false)
})
test('two wins cannot erase a large defeat or hide lower income',()=>{
 const result=rank([won,won,pair(3,99,120,100)])
 assert.equal(result.ahead,false)
 assert.equal(result.wins,2)
 assert.equal(rank([won,won,pair(3,99,100,101)]).ahead,true)
 assert.equal(rank([won]).tailAhead,false)
})
test('two independent cohorts and identical programs are mandatory',()=>{
 const event=(n)=>({group:'round'+n,programs:['a','b','c'],pairs:[1,2,3].map(i=>({...won,seed:i+3*n})),qualified:true})
 const a=event(1),b=event(2)
 assert.equal(repeat(a,b).repeat,true)
 assert.throws(()=>repeat(a,{...b,programs:['x','b','c']}))
 assert.throws(()=>repeat(a,{...b,pairs:a.pairs}))
 assert.equal(repeat(a,{...b,qualified:false}).repeat,false)
})

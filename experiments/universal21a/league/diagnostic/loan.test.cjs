'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const policy=require('./loan-policy.js')
const pick=new Function('WORK','RESOURCE_ENERGY','return '+policy.pick.toString())('work','energy')
function unit(name,distance,life=200){
 return {name,memory:{role:'u'},getActiveBodyparts:()=>1,store:{getCapacity:()=>100},
   pos:{getRangeTo:()=>distance},ticksToLive:life}
}
test('retain at least two active upgraders and never dispatch the nearly retired',()=>{
 const a=unit('a',10),b=unit('b',9),c=unit('c',2,120)
 assert.equal(pick([a,b],{}),null)
 assert.equal(pick([a,b,c],{}),b)
 c.getActiveBodyparts=()=>0
 assert.equal(pick([a,b,c],{}),null)
})
test('release a borrowed worker at the timeout, on restart or at a regular builder arrival',()=>{
 const mem={v13eStatus:{},loan:{unit:'a',start:12,site:'q'}},game={time:372}
 const assign=new Function('Game','Memory','FIND_MY_CONSTRUCTION_SITES','STRUCTURE_EXTENSION','WORK','pick',
   'return '+policy.assign.toString())(game,mem,1,'extension','work',pick)
 const workers=[unit('a',10),unit('b',9),unit('c',2)]
 const sp={room:{controller:{my:true},energyCapacityAvailable:450,find:()=>[{structureType:'extension',id:'q'}]}}
 assert.equal(assign(sp,workers,[],{},[]),undefined)
 assert.equal(mem.loan.rest,452)
 game.time=500
 assert.equal(assign(sp,workers,[],{restart:true},[]),undefined)
 assert.equal(assign(sp,workers,[{memory:{role:'b'}}],{},[]),undefined)
 assert(workers.every(w=>w.memory.role==='u'))
})

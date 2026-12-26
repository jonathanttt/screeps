'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {apply,scale,buffer,shield}=require('./home.cjs')
const vm=require('node:vm')
test('only candidate is patched, both phases apply the same trucking gates',()=>{
 const r=require('../n/match.cjs').match(69525677,0)
 const prev=r.modules[r.candidate]
 const code=apply(Object.freeze(prev))
 for(const key of ['u18remote','he_u18remote','block']){
  assert.notEqual(prev[key],code[key])
  assert.doesNotMatch(code[key],/[WE]\d+[NS]\d+/)
  new vm.Script(code[key])
 }
 assert.match(code.u18remote,/info.reserved>src.cost/)
 assert.match(code.he_u18remote,/info.reserved>src.cost/)
 assert.equal(code.kPlus,prev.kPlus)
})
test('first truck and due successor are protected; expansion needs local continuity and margin',()=>{
 const d={goal:440,capacity:80},never=()=>false,always=()=>true
 assert(scale(d,0,4,6,2,1,1,false,never))
 assert(scale(d,200,4,6,2,1,1,true,never))
 assert(!scale(d,200,4,6,2,2,1,false,always))
 assert(!scale(d,200,4,10,2,1,1,false,always))
 assert(!scale(d,200,4,10,2,2,0,false,always))
 assert(!scale(d,200,4,10,2,2,1,false,never))
 assert(!scale(d,450,4,10,2,2,1,false,always))
 assert(scale(d,200,4,10,2,2,1,false,(q,p)=>q.capacity===200&&p===4))
 assert(scale(d,200,4,9,3,2,1,false,always))
 assert.equal(d.capacity,80)
})
test('miners buffer only against inbound capacity under safe conditions',()=>{
 const car={memory:{role:'rc'},store:{getFreeCapacity:()=>200},ticksToLive:200}
 assert(buffer([car],100,0,'energy'))
 assert(!buffer([car],180,0,'energy'))
 assert(!buffer([car],100,1,'energy'))
 car.memory.returning=true
 assert(!buffer([car],100,0,'energy'))
 car.memory.returning=false;car.memory.withdrawn=true
 assert(!buffer([car],100,0,'energy'))
})
test('defensive armor keeps the escort affordable and cannot inflate raids',()=>{
 assert.equal(shield(null,1,800),0)
 assert.equal(shield({danger:false},1,800),0)
 assert.equal(shield({danger:true},0,800),0)
 for(const cap of [600,650,700,750,800]){
   const n=shield({danger:true},1,cap)
   assert(n<=2&&600+n*60<=cap)
 }
 assert.equal(shield({danger:true},1,800),2)
})

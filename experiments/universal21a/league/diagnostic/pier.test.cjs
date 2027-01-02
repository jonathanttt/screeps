'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {build,serve}=require('./pier-policy.js')
function example(){
 const room={name:'A',controller:{level:5}},sp={room,pos:{getRangeTo:()=>15}}
 const site={id:'tower',progressTotal:5000,structureType:'tower'}
 const c={room,ticksToLive:500,store:{energy:0,getFreeCapacity:()=>150},memory:{role:'b'},
   pos:{inRangeTo:()=>true,getRangeTo:()=>10}}
 Object.assign(globalThis,{RESOURCE_ENERGY:'energy',STRUCTURE_TOWER:'tower',OK:0,Memory:{
   v13eStatus:{tick:101,wartime:{}},v13e:{infra:{}},v21i:{j:{}}
 },Game:{time:101,getObjectById:()=>site}})
 const tr={name:'car',room,store:{energy:250},memory:{remote:true},ticksToLive:900,pos:{getRangeTo:t=>t===c?1:12},transfer:()=>0}
 return {sp,c,site,tr}
}
test('one transfer per tick even with a second eligible car',()=>{
 const {sp,c,tr,site}=example()
 assert(build(c,site,sp))
 assert(serve(tr,sp,[c]))
 assert(!serve(tr,sp,[c]))
 assert.equal(Memory.pier.sent,150)
 assert.equal(tr.memory.arrived,250)
})
test('leave blocked orders alone and let the empty builder resume ordinary supply',()=>{
 const {sp,c,tr,site}=example()
 build(c,site,sp)
 Memory.v21i.j.floor=true
 assert(!serve(tr,sp,[c]))
 Memory.v21i.j.floor=false
 tr.transfer=()=>-1
 assert(!serve(tr,sp,[c]))
 assert(!Memory.pier.sent)
 Game.time=Memory.v13eStatus.tick=187
 assert(!build(c,site,sp))
 assert(!serve(tr,sp,[c]))
})
test('never send two vehicles after a worker, cancel the detour after the deadline',()=>{
 const {sp,c,tr,site}=example()
 build(c,site,sp)
 tr.pos.getRangeTo=t=>t===c?4:10
 tr.moveTo=()=>0
 assert(serve(tr,sp,[c]))
 assert(!serve({...tr,name:'car2'},sp,[c]))
 Game.time=Memory.v13eStatus.tick=111
 build(c,site,sp)
 assert(!serve(tr,sp,[c]))
})

'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {choose,run}=require('./salvage-policy.js')
const {patch,tasks}=require('./salvage.cjs')
const pos=(x,y)=>({x,y,isNearTo(o){return this.getRangeTo(o)<=1},getRangeTo(o){const q=o.pos||o;return Math.max(Math.abs(q.x-x),Math.abs(q.y-y))}})
const pile=(x,amount)=>({id:x,amount,resourceType:'energy',pos:pos(x,12)})
test('only local mine surplus can send a live builder away',()=>{
 const get=(a,life=300)=>choose(a,pos(20,11),pos(19,13),[pos(10,12)],50,life)
 const p=pile(10,900)
 assert.equal(get([pile(12,599),pile(20,2000)]),null)
 assert.equal(get([p],50),null)
 assert.equal(get([p,pile(12,900)]).id,12)
 assert.equal(get([{...p,resourceType:'O'}]),null)
})
test('the builder falls back to normal supply if a truck empties the pile',()=>{
 const p=pile(10,900)
 const c={memory:{role:'b'},store:{energy:0,getFreeCapacity:()=>50},ticksToLive:300,pos:pos(20,11)}
 const target={progressTotal:3000,structureType:'extension',pos:pos(19,13)}
 const room=c.room={name:'home',find:n=>n===2?[p]:[pos(10,12)],energyAvailable:255,energyCapacityAvailable:550}
 const sp={room,store:{energy:100}}
 const game={time:100,getObjectById:()=>p}
 const runGame=new Function('choose','Game','Memory','FIND_DROPPED_RESOURCES','FIND_SOURCES','RESOURCE_ENERGY','STRUCTURE_EXTENSION','return '+run.toString())(choose,game,{},2,3,'energy','extension')
 const check=(hold=false)=>runGame(c,target,sp,{hold},false,()=>{})
 assert.equal(check(),false)
 game.time=112
 assert.equal(check(),true)
 p.amount=399
 assert.equal(check(),false)
 assert(!c.memory.salvageTrip)
 game.time=300
 assert.equal(check(true),false)
})
test('same two programs and four runs per seat',()=>{
 const jobs=tasks()
 assert.equal(new Set(jobs.map(j=>j.done)).size,8)
 const m={infra:"  const reserved=require('dx').mason(c,target,sp,state)"}
 m.he_infra=m.infra
 assert.equal(patch(m,'Base'),patch(m,'Repeat'))
 assert.deepEqual(patch(m,'Recover'),patch(m,'Again'))
})

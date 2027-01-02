'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {quote,plan,order}=require('./shift-policy.js')
const {patch}=require('./spawn-slot.cjs')
const {digest}=require('./shift-report.cjs')
function example(){
 Object.assign(globalThis,{WORK:'work',MOVE:'move',CARRY:'carry',Game:{time:800},
   Memory:{shift:{seats:6},v21i:{j:{work:10}}}})
 const room={name:'R',controller:{level:4},energyCapacityAvailable:700,energyAvailable:700}
 const unit=(role,slot,ttl)=>({memory:{slot,v13e:true,role},room,ticksToLive:ttl,body:Array.from({length:5},()=>({type:'work',hits:100}))})
 const team=[unit('u',0,90),unit('u',1,125),unit('u',2,700),unit('m',0,850),unit('m',1,780),
  unit('c',0,870),unit('c',1,930),unit('c',2,920)]
 const sp={room},j=Memory.v21i.j,before={ok:true,tick:799,paths:{costs:[0,0,0,0,42],sources:[[],[]]}}
 return {sp,j,before,team,unit}
}
test('price and slot depend on survivors including already spawning replacements',()=>{
 const {team,unit}=example()
 assert.equal(quote(700,42,team).future,5)
 team.push({...unit('u',3,0),spawning:true})
 assert.equal(quote(700,42,team).future,10)
 assert.equal(quote(700,42,team).slot,4)
 team.push({...unit('u',4,0),spawning:true})
 assert.equal(quote(700,42,team),undefined)
})
test('never exceed capacity, occupy another seat, or delay a critical bid',()=>{
 for(let cap=500;cap<=1150;cap+=50){
   const {sp,j,before,team}=example()
   sp.room.energyAvailable=sp.room.energyCapacityAvailable=cap
   plan(sp,team,j,before)
   const o=order(6,[{},{}])
   assert.equal(o.memory.slot,3)
   assert.equal(o.memory.field,1)
   assert.equal(o.body.reduce((n,b)=>n+(b==='work'?100:50),0),j.reserve)
   assert(j.reserve<=cap)
   assert.equal(order(3,[{},{}]),undefined)
 }
 for(const flag of ['floor','hold','coverBid','relief','reserve','due']){
   const {sp,j,before,team}=example()
   j[flag]=true
   plan(sp,team,j,before)
   assert(!j.shift)
 }
})
test('no handoff while in crisis, using stale state or underfunded',()=>{
 for(const check of ['stale','war','low','noSlot','busy','trucks']){
   const {sp,j,before,team}=example()
   if(check==='stale')before.tick--
   if(check==='war')before.wartime={pause:true}
   if(check==='low')sp.room.energyAvailable=300
   if(check==='noSlot')Memory.shift.seats=3
   if(check==='busy')sp.spawning={}
   if(check==='trucks')team.pop()
   plan(sp,team,j,before)
   assert(!j.shift)
 }
})
test('energy hold has a real time limit and can resume with funding',()=>{
 const {sp,before,team}=example()
 sp.room.energyAvailable=500
 for(let t=0;t<40;t++){
   const j={work:10}
   Game.time=800+t
   before.tick=Game.time-1
   plan(sp,team,j,before)
   assert.equal(!!j.shift,t<22)
 }
 sp.room.energyAvailable=700
 const j={work:10}
 plan(sp,team,j,before)
 assert(j.shift)
})
test('patch changes only selected seat and leaves remote actions executing',()=>{
 const {r,job}=require('./pursuit.cjs').build(4,'Charter')
 const m=require('./sentry.cjs').patch(r.modules[job.seat],'Medic')
 const old=patch(m,'Last'),live=patch(m,'Shift')
 assert(!old.shift)
 assert.deepEqual(live,patch(m,'ShiftRepeat'))
 for(const p of ['','he_']){
   const remote=live[p+'u18remote'],scale=live[p+'u16scale']
   assert(remote.indexOf('if(j.shift||')>remote.indexOf('for(const c of units)'))
   assert(scale.indexOf('if(critical)return critical')<scale.indexOf('const handoff='))
 }
 assert(live.iCampaign.indexOf("require('shift')")<live.iCampaign.indexOf("require('press')"))
 assert.throws(()=>require('./shift.cjs').patch(live))
})
test('snapshot action boundary counts walking, starving and loaded work separately',()=>{
 const u={name:'u1',room:'R',_id:3,type:'creep',body:[{type:'work'},{type:'work'}],x:5,y:5,store:{energy:0},ageTime:14024}
 const ctx={all:[{type:'spawn',room:'R',x:5,y:6},{type:'controller',room:'R',x:20,y:20},u],
  owner:()=>0,seat:0,C:{WORK:'work'},mem:[{creeps:{u1:{role:'u',slot:0}}}],logs:[]}
 const step=require('./shift-trace.cjs').watch()
 step({...ctx,t:0})
 u.x=u.y=19
 step({...ctx,t:1})
 u.store.energy=4
 step({...ctx,t:2})
 ctx.all.pop()
 const leg=step({...ctx,t:3})
 assert.equal(leg.work,4)
 assert.equal(leg.dry,2)
 assert.equal(leg.cohort.u1.outside,2)
 assert.equal(leg.cohort.u1.arrive,1)
 assert.equal(leg.cohort.u1.due,24)
 assert.throws(()=>digest({leg:{...leg,work:5}}))
})

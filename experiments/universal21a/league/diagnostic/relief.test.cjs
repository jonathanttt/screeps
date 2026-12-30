'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {choose,request,protect}=require('./relief-policy')
const {plan,roster}=require('./relief.cjs')
const room={controller:{level:3},energyCapacityAvailable:450,name:'W2N2',find:()=>[]}
const unit=(role,field=0,slot=0)=>({room,ticksToLive:500,memory:{v13e:true,role,field,slot},getActiveBodyparts:()=>2})
const core=[unit('m'),unit('c')]
test('below 650 rescue has hysteresis, recovery and a war override',()=>{
 const s={}
 assert.equal(choose(s,{...room,controller:{level:2}},core,10,false),undefined)
 assert.equal(choose(s,{...room,energyCapacityAvailable:650},core,11,false),undefined)
 assert.equal(choose(s,room,core,12,true),undefined)
 assert.equal(choose(s,room,core,13,false),'c')
 const pair=[...core,unit('c',0,1)]
 assert.equal(choose(s,room,pair,14,false),'u')
 const tech=[...pair,unit('u')]
 assert.equal(choose(s,room,tech,15,false),'c')
 assert.equal(choose(s,room,[...tech,{...unit('c'),ticksToLive:0,spawning:true}],16,false),undefined)
 assert.equal(s.first,13)
 assert.equal(s.ticks,3)
 assert.equal(s.end,16)
 assert.equal(choose(s,room,tech,17,false),undefined)
 assert.equal(choose(s,room,[],18,false),'bootstrap')
 assert.equal(request([],{relief:'bootstrap'}),undefined)
 assert.equal(choose(s,room,core,19,true),undefined)
 assert.equal(s.on,false)
})
test('orders stay affordable, choose the less served field and preserve slots',()=>{
 Object.assign(global,{CARRY:'carry',WORK:'work',MOVE:'move',Game:{time:123}})
 const truck=request([...core,unit('m',1)],{relief:'c'})
 assert.deepEqual(truck.memory,{role:'c',field:1,slot:0,key:'c1-0',relief:true})
 assert.equal(request(core,{relief:'c'}).memory.slot,1)
 const tech=request([...core,unit('w')],{relief:'u'})
 assert.equal(tech.memory.slot,1)
 const cost=x=>x.body.reduce((s,p)=>s+(p==='work'?100:50),0)
 assert.equal(cost(truck),200)
 assert.equal(cost(tech),300)
})
test('reserve the spawn only while home is safe and close the log after crossing 650',()=>{
 Object.assign(global,{Game:{time:200},Memory:{},FIND_HOSTILE_CREEPS:1,ATTACK:2,RANGED_ATTACK:3})
 const j={}
 protect({room},core,j,{ok:true,wartime:{pause:true}})
 protect({room:{...room,find:()=>[unit('hostile')]}},core,j,{ok:true})
 assert.deepEqual(j,{})
 protect({room},core,j,{ok:true})
 assert.equal(j.floor,true)
 assert.equal(j.reserve,200)
 protect({room:{...room,energyCapacityAvailable:650}},core,{}, {ok:true})
 assert.equal(Memory.relief.on,false)
})
test('paired rematch freezes all seats, terrain, opponents and other Corsair code',()=>{
 const schedule=plan()
 assert.equal(schedule.length,8)
 assert.deepEqual(schedule,require('./relief-lock.json'))
 const a=roster().Relief.m,b=require('./dividend.cjs').finalists().Corsair.m
 assert.deepEqual(Object.keys(a).filter(k=>a[k]!==b[k]).sort(),['iCampaign','jControl','relief'])
 for(const k of ['iCampaign','jControl','relief'])new Function(a[k])
})

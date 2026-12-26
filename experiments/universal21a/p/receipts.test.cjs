'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {createReceipts}=require('./receipts.cjs')
test('physical births, previous builders, unboosted cost and owner separation',()=>{
 const c=createReceipts()
 const all=[],creeps={}
 const add=(name,role,body,user=0)=>{
  all.push({type:'creep',_id:name,name,user,body:body.map(type=>({type})),spawning:true})
  creeps[name]={role,v13e:true,remote:true,target:'north',line:1}
 }
 add('a','rm',Array(5).fill('w'));add('b','rc',['c']);add('c','rv',['v'])
 add('other','rv',['v'],1)
 add('escort','intercept',['r','m']);creeps.escort.v21i='escort'
 const C={WORK:'w',BODYPART_COST:{r:150,m:50},STRUCTURE_ROAD:'road',EVENT_BUILD:3,EVENT_RESERVE_CONTROLLER:4}
 const logs=['[]','[]']
 const observe=()=>c.step({all,candidate:0,owner:c=>c.user,mem:[{creeps}],result:{players:[{room:0}]},logs,C})
 assert.equal(observe().trucks,1)
 add('d','rc',['c']);all.shift()
 const build=(objectId,incomplete)=>({event:3,objectId,data:{structureType:'road',incomplete,amount:4}})
 logs[0]=[build('a',false)]
 logs[1]=JSON.stringify([build('other',false),build('a',true),build('a',false),{event:4,objectId:'c'},{event:4,objectId:'other'}])
 assert.deepEqual(observe(),{trucks:2,extraTrucks:1,reservers:1,reserveActions:1,bigMiners:1,roads:1,roadEnergy:8,homeRoads:1,homeRoadEnergy:4,escorts:1,escortCost:200})
})

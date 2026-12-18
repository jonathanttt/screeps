'use strict'
const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict')
const {observe,init,review,choose,route,pressure}=require('./policy')
const {prepare}=require('./plan.cjs')
Object.assign(global,{RESOURCE_ENERGY:'energy',FIND_STRUCTURES:1,FIND_MY_CONSTRUCTION_SITES:2,FIND_DROPPED_RESOURCES:3,
 STRUCTURE_ROAD:'road',STRUCTURE_CONTAINER:'container'})
const room={name:'base',controller:{level:4},find:()=>[]}
const P={spawn:[10,10],coords:[[[15,20],[12,30]]],controllers:[[22,25]],terrain:['0'.repeat(2500)]}
const truck=(x,y,e)=>({memory:{field:2,out:!!e},store:{energy:e},pos:{x,y,inRangeTo:t=>Math.abs(t.pos.x-x)<=5},
 ticksToLive:500,room,name:e?'loaded':'receiver'})
beforeEach(()=>{global.Game={time:1};global.Memory={}})
function trial(){
 const s=init()
 s.heat[1020]=[20,12,10,4]
 Game.time=3000
 review(s,P,room)
 assert.equal(s.phase,'ground')
 return s
}
test('V10 route, map, source plans and body roster retained for both competitors',()=>{
 for(const seed of [11989,41019,59366]){
   const base=require('../v10/plan.cjs').prepare(seed,'open','both')
   const d=prepare(seed,'open','dynamic')
   assert.deepEqual(d.world,base.world);assert.deepEqual(d.players,base.players)
   for(const [i,m] of d.modules.entries()){
     for(const name of ['plan','hub','flow','transit','scout'])assert.equal(m[name],base.modules[i][name])
     assert.equal(m.adaptive.split('module.exports.loop')[0],base.modules[i].adaptive.split('module.exports.loop')[0])
     for(const [k,v] of Object.entries(m)){
       if(k!=='plan')assert.equal(v,d.modules[1][k])
       new Function('module','require',v)
     }
   }
 }
})
test('parked trucks contribute no heat, moving trucks with a peer produce overlap',()=>{
 const s=init()
 for(let i=0;i<80;i++)observe(s,[truck(20,20,150),truck(20,19,0)])
 assert.equal(choose(s,P,room),null)
 for(let i=0;i<40;i++)observe(s,[truck(20+i%2,20,150),truck(20+i%2,19,0)])
 assert(choose(s,P,room).meet>0)
})
test('no trials at spawn, near controller or on extensions',()=>{
 const s=init()
 s.heat={510:[99,99,99,4],1272:[99,99,99,4],1020:[99,99,99,4]}
 assert.equal(choose(s,P,{find:()=>[{structureType:'extension',pos:{x:20,y:20}}]}),null)
})
test('two low-use windows withdraw a trial',()=>{
 const s=trial()
 for(const tick of [4500,6000]){Game.time=tick;review(s,P,room)}
 assert.equal(s.phase,'watch');assert.equal(s.site,null)
})
test('throughput alone is not demand, and a quiet window resets the streak',()=>{
 const s=trial()
 assert(!pressure(8000,8010,0));assert(!pressure(2999,4000,20))
 for(const blocked of [10,0,8]){
   Game.time+=1500;s.picked+=3400;s.dropped+=3450;s.blocked=blocked
   review(s,P,room);assert.equal(s.phase,'ground')
 }
 Game.time+=1500;s.picked+=3200;s.dropped+=3600
 review(s,P,room);assert.equal(s.phase,'build')
 assert.deepEqual(s.history.map(h=>h.phase),['watch','ground','build'])
})
test('no speculative late construction, and watch leaves hub logic untouched',()=>{
 const s=trial();Game.time=22000;s.picked=5000;s.dropped=5400;s.good=2
 review(s,P,room);assert.equal(s.phase,'ground')
 const hubs=['test']
 assert.equal(route([],P,room,null,{relay:(fleet,h)=>h},hubs),hubs)
})
test('V12 and dynamic both compile from the same harness, without starting a simulation',()=>{
 const fs=require('fs'),cp=require('child_process'),args=process.argv
 const spawn=cp.spawnSync,write=fs.writeFileSync,exists=fs.existsSync,mkdir=fs.mkdirSync
 try{
   fs.existsSync=()=>false;fs.mkdirSync=()=>{};cp.spawnSync=()=>({status:0})
   for(const name of ['dynamic','container']){
     process.argv=['node','run.cjs',name,'41019-open']
     let checked=false
     fs.writeFileSync=(file,s)=>{new Function(s);assert.equal(s.includes('phase,site,history,checks'),name==='dynamic');assert(s.includes('invaderHarvested'));checked=true}
     if(name==='dynamic')require('./run.cjs')
     else require('../v12/run.cjs').run()
     assert(checked)
   }
 }finally{cp.spawnSync=spawn;fs.writeFileSync=write;fs.existsSync=exists;fs.mkdirSync=mkdir;process.argv=args}
})

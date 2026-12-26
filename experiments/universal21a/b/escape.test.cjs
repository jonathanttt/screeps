'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict'),vm=require('node:vm')
const {install,forecast}=require('./escape.cjs')
const {compile}=require('../build.cjs')
test('H leaves E production, map inputs and movement unchanged',()=>{
 const base=require('./policy.cjs').install(compile('W3N2').modules,'E')
 const h=install({...base})
 assert.deepEqual(Object.keys(h).filter(k=>h[k]!==base[k]),['intercept'])
 new vm.Script(h.intercept)
 assert.throws(()=>install(h),/hook drift/)
})
function fixture(){
 const home={name:'home'}
 const tile=(x,y=10)=>({x,y})
 const exit=tile(49)
 const path=Array.from({length:14},(_,i)=>tile(36+i))
 const terrain={get:()=>0}
 const room={name:'remote',controller:{pos:tile(5)},find:()=>[],getTerrain:()=>terrain}
 const c={room,memory:{role:'rm'},body:['work','work','carry','move'].map(type=>({type})),
   getActiveBodyparts:()=>1,pos:{...tile(35),findClosestByPath:()=>exit},
   store:{getUsedCapacity:()=>4,energy:4}}
 const foe={pos:tile(10)}
 const ctx=vm.createContext({Game:{map:{describeExits:()=>({3:'home'})}},
   PathFinder:{CostMatrix:class {set(){}},search:()=>({incomplete:false,path})},
   MOVE:'move',CARRY:'carry',CARRY_CAPACITY:50,FIND_STRUCTURES:1,FIND_SOURCES:2,
   TERRAIN_MASK_SWAMP:2,STRUCTURE_ROAD:'road',OBSTACLE_OBJECT_TYPES:[]})
 const run=vm.runInContext('('+forecast.toString()+')',ctx)
 const predict=(last=9,fatigue=0,enemyDelay=0)=>run(c,home,foe,tile(last),fatigue,enemyDelay)
 return {predict,c,terrain,room,foe}
}
test('a loaded slow miner has to escape earlier than an empty truck',()=>{
 const {c,predict}=fixture()
 const risk=predict()
 assert.equal(risk.cutoff,true)
 assert.equal(risk.steps,14)
 assert.equal(risk.retreatEta,40)
 assert.equal(risk.weight,3)
 assert.equal(predict(9,3).retreatEta,43)
 assert.equal(predict(9,0,12).cutoff,false)
 c.body=[{type:'carry'},{type:'move'}]; c.store.getUsedCapacity=()=>0
 assert.equal(predict().retreatEta,14)
 assert.equal(predict().cutoff,false)
})
test('stationary and departing observers do not trigger the extra cutoff',()=>{
 const {predict}=fixture()
 assert.equal(predict(10).cutoff,false)
 assert.equal(predict(11).cutoff,false)
})
test('terrain and active MOVE change the escape budget',()=>{
 const {predict,terrain,c}=fixture()
 terrain.get=(x)=>x===36?2:0
 assert.equal(predict().retreatEta,52)
 c.getActiveBodyparts=()=>2
 assert.equal(predict().retreatEta,33)
 c.getActiveBodyparts=()=>0
 assert.equal(predict().cutoff,true)
})

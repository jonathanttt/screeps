'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
test('the final production observer reads the entrant seat before writing the flow audit',t=>{
 const engine=require('../../v22/engine.cjs'),p=require('./pursuit.cjs')
 for(const [mod,key] of [['../engine/run.cjs','observe'],['./anchor.cjs','tracker'],['./charter.cjs','observer'],['./home-meter.cjs','meter'],['./tap.cjs','observer']])
   t.mock.method(require(mod),key,()=>()=>{})
 let seen=false
 t.mock.method(engine,'startMatch',({observe})=>{
   const flow={samples:19999},result={},mem=[{},{},{directFlow:flow},{}]
   const ctx={switchI:{league:[{},{},{},{}]},tick:19999,all:[],logs:[],mem,result}
   observe(ctx)
   assert.equal(result.directFlow,undefined)
   observe({...ctx,tick:20000})
   assert.equal(result.directFlow,flow)
   assert.deepEqual(result.pursuit.orders,[])
   seen=true
 })
 const args=process.argv.slice()
 try{p.run(3,'NetCarry',39732)}finally{process.argv.splice(0,process.argv.length,...args)}
 assert(seen)
})
const {evidence,firstChange}=require('./site-report.cjs')
test('the first execution change is not necessarily an effect of queue trimming',()=>{
 const h={tick:120,role:'c',cost:300},r={tick:90,role:'rm',cost:300}
 const base={pursuit:{orders:[r,h]}}
 const game={complete:true,directFlow:{tick:20000,samples:19000,lines:{
  a:{credited:510,reduced:37,firstQueue:1400,queueTicks:4,original:9,adjusted:7}}},
  berth:{shared:540},pursuit:{orders:[{...r,target:'X'},h,{...h,tick:1230}]}}
 const m=evidence(game,base)
 assert.equal(m.shared-m.credited,30)
 assert.equal(m.change.tick,90)
 assert.equal(m.car.tick,1230)
 assert.equal(m.car.tap,null)
 assert(m.car.tick<m.firstQueue)
 assert.equal(firstChange([h],[{...h}]),null)
 assert.equal(firstChange([{...r,line:'seed1'}],[{...r,line:'seed2'}]),null)
 assert.throws(()=>evidence({...game,complete:false},base))
})

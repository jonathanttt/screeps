'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {plans,tasks}=require('./rematch.cjs')
const {rimPlan,file,validateProbe}=require('./duel.cjs')
test('the rematch pins an impassable perimeter without moving either player',()=>{
 const pair=require('./overmind-pair.json')
 for(const [i,p] of plans.entries()){
   const {wallTerrain,variant,actionLog,...rest}=p
   assert.equal(actionLog,'harvest-container-v1')
   assert.equal(variant,'PoolBoundary')
   assert.deepEqual({...rest,variant:'PoolBunker'},pair[i])
   assert.equal(wallTerrain.length,20)
   assert(wallTerrain.every(k=>!p.rooms.includes(k)))
   assert.notEqual(file(p),file(pair[i]))
   assert.equal(tasks()[i].done,file(p))
 }
 assert.deepEqual(plans[0].wallTerrain,plans[1].wallTerrain)
 assert.throws(()=>rimPlan(require('./pair.json')[0]))
 assert.throws(()=>validateProbe({...require('./overmind-check.json'),synthetic:'jump3'},pair[0]))
})
test('a denied action is recorded, never a permit to ignore script exceptions',()=>{
 const {monitor}=require('./boundary.cjs')
 const line='&#x3C;font color=&#x27;red&#x27;&#x3E;ERROR  &#x3C;/font&#x3E; 9976 <a href="#room">[harvest:5b1eec&#x3E;mine]</a>: cannot build container at [W3N2, 24, 31]! Result: -7'
 const log={},message={messages:{log:[line]}}
 assert.equal(monitor(message,log),false)
 assert.equal(monitor(message,log),false)
 assert.equal(log['W3N2/24/31/-7'].count,2)
 assert.equal(monitor({...message,error:'unhandled'},log),true)
 assert.equal(monitor({messages:{log:[line,'error: different problem']}},log),true)
 assert.equal(monitor({messages:{log:[line+' exception']}},log),true)
 assert.equal(monitor({messages:{log:['ERROR unknown: -7']}},log),true)
})
test('partial traces cannot contribute a win or enter the scorer',()=>{
 const {summary}=require('./duel.cjs')
 for(const q of require('./observer.json')){
   if(q.valid){
     assert(q.players.every(x=>x.valid))
     assert.equal(q.through,20000)
   }else{
     assert(q.through<20000)
     assert(q.trace&&q.players.every(x=>x.score===undefined))
     assert.throws(()=>summary(q,plans[q.leg]))
   }
   for(const [j,side] of q.end.entries())
     for(const key of ['remote','returned','delivered','build','upgrades'])
       assert.equal(q.windows.reduce((v,w)=>v+w.sides[j][key],0),side[key])
 }
})

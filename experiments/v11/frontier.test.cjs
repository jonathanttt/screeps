const test=require('node:test'),assert=require('node:assert/strict')
const {board}=require('../v9/grid.cjs')
const {neighbours,estimate,frontier,decide,observe,routes}=require('./frontier.cjs')
test('no row wrapping, expansion only through funded supply nodes',()=>{
 assert.deepEqual(neighbours(2),[1,5])
 const map=new Map([[0,{steps:0,active:true,spare:10}],[1,{steps:27,parent:0,active:false,spare:5}]])
 assert(!frontier(map).some(n=>n.room===2))
 const ok={returned:1700,spawn:300,roads:20,claim:0}
 observe(map,1,ok);observe(map,1,ok)
 assert(frontier(map).some(n=>n.room===2))
 const intel=[{via:1,room:2,age:1,rate:4,steps:28}]
 const budget={trucks:5,energy:3000,reserve:650}
 assert.equal(decide(map,intel,budget)[0].action,'pilot')
 assert(!decide(map,intel,{...budget,trucks:1}).some(n=>n.action==='pilot'))
 assert(!decide(map,[{...intel[0],denied:true}],budget).some(n=>n.action==='pilot'))
 map.set(2,{parent:1})
 observe(map,1,{...ok,returned:0})
 assert.deepEqual(observe(map,1,{...ok,returned:0}).rooms,[1,2])
 assert.equal(map.size,1)
})
test('weighted route candidates from 41019 reach neighbouring mines',()=>{
 const w=board(41019)
 for(const dest of neighbours(0))assert(routes(w,0,w.spawns[0],dest).every(o=>o&&o.weightedCost>0))
 assert(estimate({steps:100,rate:5}).trucks>estimate({steps:20,rate:5}).trucks)
})
test('budget respects the selected truck body and stale reports need a scout',()=>{
 const map=new Map([[0,{steps:0,active:true,spare:10}]])
 const obs={via:0,room:1,age:10,steps:25,rate:5,truckCost:550}
 const budget={trucks:4,reserve:650,energy:1600}
 const choose=o=>decide(map,[o],budget).find(x=>x.room===1).action
 assert.equal(choose(obs),'hold')
 assert.equal(choose({...obs,truckCost:300}),'pilot')
 assert.equal(choose({...obs,age:501}),'scout')
})

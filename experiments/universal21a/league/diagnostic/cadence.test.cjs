'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const source=fs.readFileSync(require.resolve('./shift-policy.js'),'utf8').replaceAll('\r\n','\n')
const m=require('./cadence.cjs').patch({shift:source}),box={}
new Function('module','require',m.shift)(box,require)
const {advance,quote,plan}=box.exports
function team(ttls){
 global.WORK='work'
 global.Memory={shift:{seats:18}}
 return ttls.map((ticksToLive,slot)=>({ticksToLive,memory:{slot,role:'u',v13e:true},
  body:Array.from({length:5},()=>({type:WORK,hits:100}))}))
}
test('queue the next Shift order early only if a second retirement needs the slot',()=>{
 const crew=team([180,222,620])
 assert.equal(quote(700,54,crew),undefined)
 const q=advance(700,54,crew)
 assert.equal(q.dueIn,-18)
 assert.equal(q.spacing,46)
 assert.equal(q.advance,true)
 assert.equal(q.lead,148)
 const later=quote(700,54,team([148,190,588]))
 for(const k of ['price','w','carry','slot','future'])assert.equal(q[k],later[k])
 assert.equal(advance(700,54,team([180,241,620])),undefined)
 assert.equal(advance(700,54,team([180,240,620])).dueIn,0)
})
test('do not double count births or change existing due bids',()=>{
 const crew=team([180,222,620,1500]);crew[3].spawning=true
 assert.equal(advance(700,54,crew),undefined)
 const due=team([100,140,620])
 assert.deepEqual(advance(700,54,due),quote(700,54,due))
 assert.equal(advance(450,54,crew),undefined)
 assert.equal(advance(700,Infinity,crew),undefined)
})
test('anticipation still yields to wartime, trucks and production protection',()=>{
 const room={name:'home',controller:{level:3},energyCapacityAvailable:700,energyAvailable:700}
 global.Game={time:500}
 const before={ok:true,tick:499,paths:{costs:[0,0,0,0,54],sources:[1,2]}}
 for(const gate of ['reserve','floor','coverBid','relief','hold','due','blockRemote','busy','none']){
   const crew=team([180,222,620,801,801,801,801,801])
   for(const [i,c] of crew.entries()){c.room=room;if(i>=3)c.memory.role=i<5?'m':'c'}
   const j={work:10,[gate]:true}
   plan({room,spawning:gate==='busy'},crew,j,{...before,wartime:{blockRemote:gate==='blockRemote'}})
   assert.equal(!!j.shift,gate==='none')
 }
})

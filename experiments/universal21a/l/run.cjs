'use strict'
const {startMatch}=require('../i/run.cjs')
const {match,hash}=require('./match.cjs')
const assert=require('node:assert/strict')
function checked(seed,i,v){
 const r=match(seed,i,v)
 if(Number(process.argv[3])===20000){
   const record=require('./protocol.json').maps.find(m=>m.seed===seed)
   assert(record,'outside the frozen draw')
   assert.equal(record.rotation,i)
   assert.equal(record.terrain,hash(r.world.terrain))
   assert.deepEqual(record.programs,r.players.map(p=>p.hash))
   assert.deepEqual(record.starts,r.players.map(p=>[p.version,p.room,p.spawn]))
 }
 return r
}
function observe({tick,result,switchI,mem}){
 const j=result.players.findIndex(p=>p.version==='V18.C')
 const ctl=mem[j].v21i
 assert(Array.isArray(ctl?.orders))
 const x=ctl.counter||{mode:'wait'}
 const c=result.counter??={modes:{defend:0,escort:0,raid:0,survey:0,wait:0},shots:0,protected:0,retasks:0,retreats:0}
 assert(Object.hasOwn(c.modes,x.mode),x.mode)
 c.modes[x.mode]++
 for(const k of ['shots','protected','retasks','retreats'])c[k]+=Number(x[k]||0)
 if(tick===1||tick%50===0||tick===result.limit)switchI.enemy=x
 result.counterOrders=ctl.orders
}
if(require.main===module)startMatch({dir:__dirname,match:checked,observe})
module.exports={observe,checked}

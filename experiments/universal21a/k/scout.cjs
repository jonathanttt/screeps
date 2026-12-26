'use strict'
// Matched control for Block: keep scouting, remove only the interceptor bid.
const assert=require('node:assert/strict')
const block=require('./block.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function match(seed,i,v){
 assert.equal(v,'Scout')
 const r=block.match(seed,i,'Block'),m=r.modules[r.candidate]
 const bid='let b=count<4?bids.sort(rank)[0]:null'
 assert.equal(m.block.split(bid).length,2)
 m.block=m.block.replace(bid,'let b=null')
 r.players[r.candidate].hash=hash(m)
 return r
}
module.exports={...block,match}

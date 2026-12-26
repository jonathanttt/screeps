'use strict'
const assert=require('node:assert/strict')
const base=require('../k/block.cjs')
const crypto=require('node:crypto')
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')
function match(seed,i,v){
 assert.equal(v,'L')
 assert([0,1,2].includes(i))
 const r=base.match(seed,i,'Block')
 const j=r.players.findIndex(p=>p.version==='V18.C')
 // Compile Block a second time at the rival's own home & seat. Both
 // colonies receive the same public home list and no rival route plans.
 const q=base.match(seed,(i+1)%3,'Block')
 assert.equal(q.candidate,j)
 assert.deepEqual(q.players[j].spawn,r.players[j].spawn)
 const m=r.modules[j]=q.modules[j]
 require('./rival.cjs').install(m)
 r.players[j].hash=hash(m)
 r.players[j].build=q.players[j].build
 r.pressure=false
 delete r.targets
 return r
}
module.exports={match,hash}

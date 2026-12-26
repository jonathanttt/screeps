'use strict'
// Reverse only the two military modules. The home, account, injected
// room information, economic code and V10 plan remain at the same seat.
const assert=require('node:assert/strict')
const base=require('../l/match.cjs')
const protocol=require('../l/protocol.json')
const {hash}=base
assert.equal(hash(protocol),'4ee1fad6e808030634476cc808ddd599d982a8c2023a9433110fdb0428649d20')
function match(seed,i,v){
 assert.equal(v,'M')
 const record=protocol.maps.find(r=>r.seed===seed)
 assert.equal(record.rotation,i)
 const r=base.match(seed,i,'L')
 assert.deepEqual(record.programs,r.modules.map(hash))
 assert.equal(record.terrain,hash(r.world.terrain))
 assert.deepEqual(record.starts,r.players.map(p=>[p.version,p.room,p.spawn]))
 const a=r.candidate,b=r.players.findIndex(p=>p.version==='V18.C')
 const [x,y]=[r.modules[a],r.modules[b]]
 assert.notEqual(x.block,y.block)
 const tmp=x.block
 x.block=y.block
 y.block=tmp
 r.players[a].version='V18.C'
 r.players[b].version='V21.A'
 for(const j of [a,b])r.players[j].hash=hash(r.modules[j])
 r.candidate=b
 const remote=hash(require('../k/block.cjs').locked.flatMap(k=>[y[k],y['he_'+k]]))
 assert.equal(remote,r.remoteHash)
 return r
}
module.exports={match}

'use strict'
const assert=require('node:assert/strict')
const parent=require('../l/audit.cjs')
const {match,hash}=require('./match.cjs')
function validate(d,seed,rotation){
 const p=require('./protocol.json')
 const index=p.maps.findIndex(m=>m.seed===seed),row=p.maps[index]
 assert(row&&row.rotation===rotation%3)
 const scores=parent.validate(d,seed,index,match,'N')
 assert.equal(hash(d.terrain),row.terrain)
 assert.deepEqual(d.players.map(x=>x.hash),row.programs)
 assert.deepEqual(d.players.map(x=>[x.version,x.room,x.spawn]),row.starts)
 assert.equal(d.engine,p.engine)
 const {nStats:s}=d
 assert(s.retaliationTicks>=0&&s.retaliationTicks<=d.limit)
 assert(s.maxActive>=0&&s.multiTicks>=0&&s.multiTicks<=d.limit)
 assert(s.counterShots>=0&&s.counterShots<=d.counter.shots)
 assert(Object.keys(s.visited).length>1)
 for(const f of d.frames){
  const n=f.switchI.n
  assert(Array.isArray(n.sites)&&Array.isArray(n.active))
  assert(n.active.every(name=>d.rooms.includes(name)))
  for(const k of ['paid','reinvest','back','seen'])assert(Number.isFinite(n[k])&&n[k]>=0,k)
  assert(n.reinvest<=n.paid)
  assert(n.active.length<=s.maxActive)
  for(const site of n.sites){
   assert(d.rooms.includes(site.name))
   assert(site.seen<=f.tick)
   if(site.seen>0)assert(s.visited[site.name]<=site.seen,'sight before entry '+site.name)
  }
 }
 return scores
}
module.exports={validate,scores:parent.scores}

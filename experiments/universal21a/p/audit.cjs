'use strict'
const assert=require('node:assert/strict')
const parent=require('../l/audit.cjs')
const {match,hash}=require('./match.cjs')
function validate(d,seed,rotation){
 const p=require('./protocol.json')
 const index=p.maps.findIndex(m=>m.seed===seed),row=p.maps[index]
 assert(row&&row.rotation===rotation%3)
 const scores=parent.validate(d,seed,index,match,'P')
 assert.equal(hash(d.terrain),row.terrain)
 assert.deepEqual(d.players.map(x=>x.hash),row.programs)
 assert.deepEqual(d.players.map(x=>[x.version,x.room,x.spawn]),row.starts)
 assert.equal(d.engine,p.engine)
 const {nStats:s}=d
 assert(s.retaliationTicks>=0&&s.retaliationTicks<=d.limit)
 assert(s.maxActive>=0&&s.multiTicks>=0&&s.multiTicks<=d.limit)
 assert(s.counterShots>=0&&s.counterShots<=d.counter.shots)
 assert(Object.keys(s.visited).length>1)
 const i=d.players.findIndex(p=>p.version==='V21.A')
 const totals=d.pStats
 assert.deepEqual(d.frames.at(-1).switchI.n.executed,totals)
 assert.equal(totals.reserveActions,d.players[i].stats.reserve)
 assert.equal(totals.reservers*650,s.byRole.rv||0)
 assert.equal(totals.escorts,d.account.sides[i].escortCount)
 assert.equal(totals.escortCost,d.account.sides[i].escortCost)
 assert(totals.extraTrucks<=totals.trucks)
 let last={}
 for(const f of d.frames){
  const n=f.switchI.n
  for(const k of Object.keys(totals))assert(Number.isSafeInteger(n.executed[k])&&n.executed[k]>=(last[k]||0),k)
  last=n.executed
  assert.equal(last.reserveActions,f.scores[i].reserve)
  assert(Array.isArray(n.sites)&&Array.isArray(n.active))
  assert(n.active.every(name=>d.rooms.includes(name)))
  for(const k of ['paid','reinvest','back','seen'])assert(Number.isFinite(n[k])&&n[k]>=0,k)
  assert(n.reinvest<=n.paid)
  assert(n.active.length<=s.maxActive)
  assert((n.redirects||0)<=(n.stops||0))
  assert((n.shifted||0)<=n.paid)
  if(n.stop){
   assert(d.rooms.includes(n.stop.room)&&n.stop.at<=f.tick&&n.stop.back<n.stop.paid)
  }
  if(n.shift){
   assert(n.shift.at<=f.tick&&n.shift.cost>0&&n.shift.from!==n.shift.to)
   assert(d.rooms.includes(n.shift.from)&&d.rooms.includes(n.shift.to))
  }
  for(const site of n.sites){
   assert(d.rooms.includes(site.name))
   assert(site.seen<=f.tick)
   if(site.seen>0)assert(s.visited[site.name]<=site.seen,'sight before entry '+site.name)
  }
 }
 return scores
}
module.exports={validate,scores:parent.scores}

'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {split}=require('./seats.cjs')
const rows=Array.from({length:16},(_,j)=>({seat:j%4,rotation:j>>2,version:(j%4+(j>>2))%4}))
test('Latin square separates versions, seats, and lobbies, and rejects unbalanced draws',()=>{
  for(const axis of ['seat','version','rotation']){
    const shares=split(rows.map(r=>({...r,growth:10+r[axis]})))
    assert.equal(shares[axis],1)
    assert.equal(shares.residual,0)
  }
  assert.throws(()=>split(rows.map(r=>({...r,growth:r.seat,version:r.seat}))))
  assert.equal(split(rows.map(r=>({...r,growth:50}))),null)
})
test('each frozen seat opens the correct policy for every rotation and accounts for mined energy',()=>{
  for(const name of ['joint','captain','growth','expansion','reinvest']){
    const jobs=require('./'+name+'-lock.json'),maps=require('./'+name+'-seats.json')
    for(const {seed,seats,shares}of maps){
      assert(Math.abs(Object.values(shares).reduce((s,x)=>s+x,0)-1)<1e-9)
      for(const seat of seats){
        assert.equal(seat.sources.reduce((s,x)=>s+x.own,0),seat.away)
        for(const leg of seat.legs){
          const job=jobs.find(j=>j.seed===seed&&j.rotation===leg.rotation)
          assert.equal(job.versions[leg.watch],leg.version)
          assert.equal(job.roles[leg.watch],seat.seat)
        }
      }
    }
  }
})

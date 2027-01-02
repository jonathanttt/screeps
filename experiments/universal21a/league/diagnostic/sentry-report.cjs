'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {arms,patch}=require('./sentry.cjs'),{file,horizon,slot}=require('./sentry-run.cjs')
const {hash}=require('../four/map.cjs')
function check(a,r){
  for(const k of ['index','slot','seed','digest','initial','engine','players','seat','horizon'])assert.deepEqual(r[k],a[k])
  assert.equal(r.slot,slot)
  assert.equal(r.horizon,horizon)
  assert.equal(r.engine,'4.4.3')
  assert.equal(r.frames.length,horizon/250+1)
  assert.equal(r.endTime,slot+horizon+1)
  assert.deepEqual(r.frames[0],a.frames[0])
  for(const [k,f] of r.frames.entries())assert.equal(f.t,k*250)
  assert.equal(r.contact,Object.values(r.positions).reduce((n,v)=>n+v,0))
  for(const o of r.births){
    assert.equal(o.price,o.medic?500:200)
    if(o.medic)assert.equal(r.arm,'Medic')
  }
  for(const [i,f] of r.frames.at(-1).stats.entries()){
    assert.equal(f.remote,Object.values(r.mined[i]).reduce((s,v)=>s+v,0))
    assert.equal(f.net,f.local+f.delivered-f.spawn-f.other)
  }
}
function row(r,leader){
  const sides=r.frames.at(-1).stats.map((a,i)=>({...a,growth:a.upgrades+a.assets-r.frames[0].stats[i].assets}))
  const us=sides[r.seat],them=sides[leader]
  return {arm:r.arm,code:r.code,cover:r.cover,first:r.first,paid:r.births.reduce((n,v)=>n+v.price,0),
    observed:r.observed,firstMedic:r.births.find(o=>o.medic)?.t??null,
    bought:r.births.length,medics:r.births.filter(o=>o.medic).length,contact:r.contact,
    hits:r.salvos,heals:r.heals,damage:r.damage[leader],theirMined:r.mined[leader],positions:r.positions,
    us,them,margin:us.growth-them.growth}
}
function report(index){
  const games=arms.map(a=>require(file(index,a))),a=games[0]
  const {job,r}=require('./pursuit.cjs').build(index,'Charter')
  const d=require('../engine/score.cjs').read(require('./pursuit.cjs').file(job.id))
  const start=d.frames[slot/50],s=job.seat
  const score=i=>require('./reach-report.cjs').sample(d,i,slot).score
  const leader=job.roles.slice(0,3).sort((a,b)=>score(b)-score(a))[0]
  assert.equal(a.seat,s)
  assert.equal(a.index,index)
  assert.equal(a.seed,job.seed)
  assert.equal(start.tick,slot)
  for(const [i,l] of start.ledger.entries()){
    assert.equal(a.frames[0].stats[i].assets,l.liquid+(l.creepValue+l.spawningValue)/2)
  }
  for(const [i,g] of games.entries()){
    check(a,g)
    assert.equal(g.arm,arms[i])
    assert.equal(g.code,hash(patch(r.modules[s],g.arm)))
  }
  const list=games.map(g=>row(g,leader))
  return {index,seed:job.seed,slot,horizon,seat:s,digest:a.digest,leader:a.players[leader],leaderSeat:leader,
    initialGap:score(s)-score(leader),list}
}
if(require.main===module){
 const results=[3,4].map(report)
 fs.writeFileSync(path.join(__dirname,'sentry-results.json'),JSON.stringify(results,null,2)+'\n')
 for(const g of results)console.table(g.list.map(o=>[g.index,o.arm,o.first,o.cover,o.bought,o.medics,
   o.paid,o.damage,o.them.remote,o.us.net,o.us.upgrades,o.margin]))
}
module.exports={check,row,report}

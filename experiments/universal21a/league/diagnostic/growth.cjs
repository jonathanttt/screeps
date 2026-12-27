'use strict'
const assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const {merge}=require('./spawn.cjs')
const seeds=[729399555,989647344],versions=['V22.Scale','V22.Build','V22','Rally']
function build(seed,rotation){
  const base=require('../../p/match.cjs').match(395811771,0,'P')
  const from=base.world.rooms[base.players[base.candidate].room]
  const bot=require('../../v22/bot.cjs'),extra={}
  for(const name of versions.slice(0,3)){
    const m=name==='V22'?bot.apply(base.modules[base.candidate]):bot.develop(base.modules[base.candidate],name)
    const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
    extra[name]={m,id,from}
  }
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],extra)
  r.league.variant='Growth'
  job.id=['Growth',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const original=require('../four/map.cjs').match(seeds[0],0,['V22','B','C','E'])
  for(const j of jobs){
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.equal(j.normalized[2],original.league.normalized[0])
    assert.equal(j.normalized[3],require('./cup.json')[0].normalized[0])
  }
  for(const seed of seeds)for(const k of [0,1,2,3])
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function summarize(rows){
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const cells=rows.filter(r=>r.version===version&&r.seed===seed)
      assert.deepEqual(cells.map(c=>c.seat).sort(),[0,1,2,3])
      const mean=k=>cells.reduce((sum,c)=>sum+c[k],0)/4
      const high=merge(cells.map(c=>c.spawn.high))
      return {version,growth:mean('growth'),adjusted:mean('adjusted'),tail:mean('tail'),
        weakest:Math.min(...cells.map(c=>c.growth)),upgrades:mean('upgrades'),
        extensions:mean('extensions'),build:mean('build'),delivered:mean('delivered'),high}
    })
    const [scale,,base,champion]=table
    const gates={beatsOriginal:scale.growth>base.growth,beatsChampion:scale.growth>champion.growth,
      noExtensionCredit:scale.adjusted>Math.max(base.adjusted,champion.adjusted),
      tail:scale.tail>Math.max(base.tail,champion.tail),floor:scale.weakest>=Math.max(base.weakest,champion.weakest),
      used:scale.high.large>0}
    const advantage=scale.growth/Math.max(base.growth,champion.growth)-1
    return {seed,table,gates,advantage,passed:Object.values(gates).every(Boolean)}
  })
  return {maps,passed:maps.every(m=>m.passed),rows}
}
function costs(d,i,s){
  const f=d.frames.at(-1),l=f.ledger[i]
  return {extensions:l.extensionValue/3000,build:f.cost[i].build,adjusted:s.growth-l.extensionValue/2}
}
if(require.main===module)require('./pool.cjs').saveOnce('growth-lock.json',plan())
module.exports={plan,build,costs,summarize}

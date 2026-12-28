'use strict'
const assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const trials=require('../../v22/pressure/trials.cjs')
const {home}=require('../../v22/pressure/lab/world.cjs')
const seeds=[984425812,557948579]
const variants=['Original','Yield4','Rally','Rally4']
const versions=['V22Fix','Yield4','RallyFix','Rally4']
let templates
function roster(){
  if(templates)return templates
  const pack=arm=>{
    const m=trials.build(arm)
    const code=arm.startsWith('Rally')?m:trials.initRecovery(m)
    const id=hash(Object.fromEntries(Object.entries(code).map(([k,s])=>[k,s.replaceAll(home,'*')])))
    return {m:code,id,from:home}
  }
  templates=Object.fromEntries(variants.map((arm,i)=>[versions[i],pack(arm)]))
  for(const [base,treatment] of [['V22Fix','Yield4'],['RallyFix','Rally4']])
    assert.deepEqual(trials.combine(templates[base].m),templates[treatment].m)
  return templates
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Joint'
  job.id=['Joint',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(s=>[0,1,2,3].map(i=>build(s,i).job))
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
  }
  for(const seed of seeds)for(let i=0;i<4;i++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[i]).sort(),[0,1,2,3])
  return jobs
}
function summarize(rows){
  assert.equal(rows.length,32)
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(seats.map(r=>r.seat).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      return {version,growth:avg('growth'),weakest:Math.min(...seats.map(s=>s.growth)),
        tail:avg('tail'),delivery:avg('delivered'),upgrades:avg('upgrades'),lost:-avg('survival')}
    })
    const effects=[0,2].map(i=>{
      const a=table[i],b=table[i+1]
      return {base:a.version,arm:b.version,growth:b.growth/a.growth-1,tail:b.tail-a.tail,
        weakest:b.weakest-a.weakest,lost:b.lost-a.lost}
    })
    return {seed,table,effects}
  })
  return {maps,rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('joint-lock.json',plan())
module.exports={build,plan,summarize}

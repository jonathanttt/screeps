'use strict'
// Pre-registered cross-league rematch. No module can see these seeds or
// selection data. All four unmodified entrants replay both maps.
const assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const {build:champion,choose}=require('../four/champion.cjs')
const wing=require('./wing.cjs')
const pool=require('./pool.cjs')
const seeds=[756851403,927586176]
function select(maps){
  assert.equal(maps.length,2)
  const total=(v,key)=>maps.reduce((n,m)=>n+m.table.find(r=>r.version===v)[key],0)
  const gap=total('Wing','growth')-total('Civil','growth')
  return gap>0||gap===0&&total('Wing','tail')>total('Civil','tail')?'Wing':'Civil'
}
function roster(leader,contender){
  assert(['Wing','Civil'].includes(contender))
  const job=require('../four/defend.lock.json')[0]
  const from='W2N2',m=champion(leader,from,job)
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  const {Corsair,Picket}=require('./picket.cjs').roster()
  const group={[leader]:{m,id,from},[contender]:wing.roster()[contender],Picket,Corsair}
  for(const ref of [job,require('./wing-lock.json')[0],require('./picket-lock.json')[0]]){
    for(const [name,t]of Object.entries(group)){
      const i=ref.versions.indexOf(name)
      if(i>=0)assert.equal(t.id,ref.normalized[i])
    }
  }
  return group
}
let active
function finalists(){
  if(active)return active
  const top=choose(require('../four/challenge.json'),require('../four/defend.json'))
  const cert=require('../four/champion.json')
  assert.equal(top.verdict,'winner')
  assert.equal(top.version,cert.version)
  const trial=require('./wing-results.json')
  const res=wing.summarize(trial.rows)
  assert.deepEqual(res.maps,trial.maps)
  active=roster(top.version,select(res.maps))
  assert.equal(active[top.version].id,cert.program)
  return active
}
function build(seed,rotation,group=finalists()){
  const {r,job}=pool.build(seed,rotation,Object.keys(group),group)
  r.league.variant='Masters'
  job.id=['Masters',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(group=finalists()){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot,group).job))
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function summarize(rows,versions=Object.keys(finalists()),draw=seeds){
  assert.equal(rows.length,32)
  assert.equal(draw.length,2)
  assert.equal(new Set(draw).size,2)
  const maps=draw.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      for(const k of ['rotation','seat'])assert.deepEqual(seats.map(r=>r[k]).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      const wins=seats.filter(r=>rows.every(t=>t.seed!==seed||t.rotation!==r.rotation||t===r||t.growth<r.growth)).length
      const weakest=Math.min(...seats.map(r=>r.growth)),floor=Math.min(...seats.map(r=>r.tail))
      return {version,wins,growth:avg('growth'),weakest,tail:avg('tail'),floor,delivery:avg('delivered'),
        lost:-avg('survival'),military:avg('military'),upgrades:avg('upgrades'),rest:avg('rest')}
    })
    const [base]=table
    const passes=[]
    for(const r of table){
      const peers=table.filter(t=>t!==r)
      r.lead=r.growth/Math.max(...peers.map(t=>t.growth))-1
      r.gates={growth:r.lead>0,income:r.tail>Math.max(...peers.map(t=>t.tail)),
        floor:r.floor>=base.floor&&r.weakest>=base.weakest,survival:r.lost<=base.lost}
      if(Object.values(r.gates).every(Boolean))passes.push(r.version)
    }
    return {seed,table,passes}
  })
  const repeat=versions.filter(v=>maps.every(m=>m.passes.includes(v)))
  const byTwenty=repeat.filter(v=>maps.every(m=>m.table.find(r=>r.version===v).lead>=.2-1e-12))
  return {maps,repeat,byTwenty,rows}
}
if(require.main===module)pool.saveOnce('masters-lock.json',plan())
module.exports={select,roster,finalists,build,plan,costs:wing.costs,summarize}

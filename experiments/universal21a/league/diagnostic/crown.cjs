'use strict'
const assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const seeds=[293204339,556291065]
const versions=['RallyFix','Civil','Horizon','Crown']
let templates
function roster(){
  if(templates)return templates
  const {RallyFix,Civil}=require('./captain.cjs').roster()
  const lease=require('./lease.cjs')
  const Horizon=lease.roster().Horizon
  const from=Civil.from,m=lease.apply(Civil.m,false,true)
  // Except for the lease module and the two remote phases, Crown must
  // preserve the exact Civil implementation, including command ownership.
  for(const key of Object.keys(Civil.m))if(!['u18remote','he_u18remote'].includes(key))assert.equal(m[key],Civil.m[key])
  assert.equal(m.lease,Horizon.m.lease)
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return templates={RallyFix,Civil,Horizon,Crown:{m,id,from}}
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Crown'
  job.id=['Crown',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const captain=require('./captain-lock.json')[0],lease=require('./lease-lock.json')[0]
  const controls=[captain.normalized[0],captain.normalized[2],lease.normalized[2]]
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.deepEqual(j.normalized.slice(0,3),controls)
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function summarize(rows){
  assert.equal(rows.length,32)
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(seats.map(r=>r.seat).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      const sum=(field,keys)=>seats.reduce((s,r)=>s+keys.reduce((n,k)=>n+(r[field][k]||0),0),0)
      return {version,growth:avg('growth'),weakest:Math.min(...seats.map(r=>r.growth)),
        tail:avg('tail'),floor:Math.min(...seats.map(r=>r.tail)),delivery:avg('delivered'),
        upgrades:avg('upgrades'),lost:-avg('survival'),dig:sum('leaseAudit',['digPaid']),
        truck:sum('leaseAudit',['truckPaid']),commands:sum('commandAudit',['fight','hold','flee'])}
    })
    const [base]=table
    const passes=[]
    for(const r of table.slice(1)){
      const crew=r.version==='Horizon'||r.commands>0
      const capital=r.version==='Civil'||r.dig+r.truck>0
      const peers=table.filter(t=>t!==r)
      r.lead=r.growth/Math.max(...peers.map(t=>t.growth))-1
      r.gates={trigger:crew&&capital,growth:r.lead>0,income:r.tail>Math.max(...peers.map(t=>t.tail)),
        floor:r.weakest>=base.weakest&&r.floor>=base.floor,survival:r.lost<=base.lost}
      if(Object.values(r.gates).every(Boolean))passes.push(r.version)
    }
    return {seed,table,passes}
  })
  const repeat=versions.slice(1).filter(v=>maps.every(m=>m.passes.includes(v)))
  return {maps,repeat,byTwenty:repeat.filter(v=>maps.every(m=>m.table.find(r=>r.version===v).lead>=.2-1e-12)),rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('crown-lock.json',plan())
module.exports={roster,build,plan,summarize}

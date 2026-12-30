'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {match,hash}=require('../four/map.cjs')
const seeds=[621950314,662860970],versions=['E','C','Civil','Wing']
function apply(base){
  const m={...base,wing:fs.readFileSync(require.resolve('./wing-policy.js'),'utf8').replaceAll('\r\n','\n')}
  function patch(a,b){
    assert.equal(m.block.split(a).length,2,a)
    m.block=m.block.replace(a,()=>b)
  }
  const loop=' for(const c of force){'
  patch(loop," const relief=require('wing').field(force,pivot,visible,book,neighbors,now)\n"+loop)
  patch('   const m=c.memory,old=book[m.target]',`   const backing=relief?.unit===c
   const m=backing?{...c.memory,target:relief.dest}:c.memory,old=book[m.target]`)
  patch('const engaged=pivot===m.target','const engaged=backing||pivot===m.target')
  return m
}
let templates
function roster(){
  if(templates)return templates
  const {Civil}=require('./captain.cjs').roster()
  const m=apply(Civil.m),from=Civil.from
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  const league=match(395811771,0,['E','C','B','Counter+'])
  const control=k=>{
    const i=league.league.roles[k]
    return {m:league.modules[i],from:league.world.rooms[league.players[i].room],id:league.league.normalized[k]}
  }
  return templates={E:control(0),C:control(1),Civil,Wing:{m,id,from}}
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Wing'
  job.id=['Wing',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const ref=require('../four/challenge.lock.json')[0]
  const controls=versions.slice(0,2).map(v=>ref.normalized[ref.versions.indexOf(v)])
  controls.push(require('./crown-lock.json')[0].normalized[1])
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
function costs(d,i){
  const prev=d.frames.at(-101).scores[i],end=d.frames.at(-1).scores[i]
  const best=Math.max(0,...Object.entries(end.rooms).map(([n,v])=>v-(prev.rooms[n]||0)))
  const rest=end.remoteHarvest-prev.remoteHarvest-best
  assert(rest>=0)
  return {best,rest}
}
function summarize(rows){
  assert.equal(rows.length,32)
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      for(const k of ['rotation','seat'])assert.deepEqual(seats.map(r=>r[k]).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      const sum=k=>seats.reduce((s,r)=>s+(r.wingAudit?.[k]||0),0)
      const wins=seats.filter(r=>rows.every(t=>t.seed!==seed||t.rotation!==r.rotation||t===r||t.growth<r.growth)).length
      return {version,wins,growth:avg('growth'),weakest:Math.min(...seats.map(r=>r.growth)),tail:avg('tail'),
        floor:Math.min(...seats.map(r=>r.tail)),delivery:avg('delivered'),lost:-avg('survival'),best:avg('best'),rest:avg('rest'),
        sent:sum('sent'),arrived:sum('arrived'),returned:sum('returned'),wait:sum('wait')}
    })
    const passes=[],civil=table[2]
    for(const r of table.slice(2)){
      const rivals=table.filter(t=>t!==r)
      r.lead=r.growth/Math.max(...rivals.map(t=>t.growth))-1
      r.gates={growth:r.lead>0,income:r.tail>Math.max(...rivals.map(t=>t.tail)),
        floor:r.weakest>=civil.weakest&&r.floor>=civil.floor,survival:r.lost<=civil.lost,
        contact:r===civil||r.arrived>0&&r.returned>0}
      if(Object.values(r.gates).every(Boolean))passes.push(r.version)
    }
    return {seed,table,passes}
  })
  const repeat=versions.slice(2).filter(v=>maps.every(m=>m.passes.includes(v)))
  return {maps,repeat,byTwenty:repeat.filter(v=>maps.every(m=>m.table.find(r=>r.version===v).lead>=.2-1e-12)),rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('wing-lock.json',plan())
module.exports={apply,build,plan,costs,roster,summarize}

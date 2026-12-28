'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {hash}=require('../four/map.cjs')
const seeds=[261431420,702637481],versions=['Civil','Crown','Picket','Corsair']
function apply(base){
  const m={...base,picket:fs.readFileSync(require.resolve('./picket-policy.js'),'utf8').replaceAll('\r\n','\n')}
  const patch=(a,b)=>{
    assert.equal(m.block.split(a).length,2,a)
    m.block=m.block.replace(a,()=>b)
  }
  const record='   visible[name]={clients,enemies,values:siege.observe(room,enemies,a,now)}'
  patch(record,record+"\n   require('picket').mark(a,now,visible[name].values)")
  const loop=' for(const c of force){'
  patch(loop," const detached=require('picket').field(force,book,active,visible,pivot,now)\n"+loop)
  patch('   const m=c.memory,old=book[m.target]',`   const raiding=detached?.unit===c
   const m=raiding?{...c.memory,target:detached.dest}:c.memory,old=book[m.target]`)
  patch('const engaged=pivot===m.target','const engaged=raiding||pivot===m.target')
  patch('   if(shot&&c.rangedAttack(shot)===OK){',`   if(shot&&c.rangedAttack(shot)===OK){
      if(raiding)require('picket').shot(c,shot,live.values)`)
  return m
}
let templates
function roster(){
  if(templates)return templates
  const {Civil,Crown}=require('./crown.cjs').roster()
  const arm=({m:base,from})=>{
    const m=apply(base)
    const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
    return {m,id,from}
  }
  return templates={Civil,Crown,Picket:arm(Civil),Corsair:arm(Crown)}
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Picket'
  job.id=['Picket',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const ids=require('./crown-lock.json')[0].normalized
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.deepEqual(j.normalized.slice(0,2),[ids[1],ids[3]])
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function costs(d,i){
  const combat=d.frames.at(-1).account.combat[i]
  return {enemyLoss:combat.reduce((s,t,j)=>s+(j===i?0:t.lostCost),0)}
}
function summarize(rows){
  assert.equal(rows.length,32)
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(seats.map(r=>r.seat).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      const sum=k=>seats.reduce((s,r)=>s+(r.picketAudit[k]||0),0)
      return {version,growth:avg('growth'),weakest:Math.min(...seats.map(r=>r.growth)),tail:avg('tail'),
        floor:Math.min(...seats.map(r=>r.tail)),delivery:avg('delivered'),lost:-avg('survival'),
        military:avg('military'),enemyLoss:avg('enemyLoss'),sent:sum('sent'),arrivals:sum('arrivals'),
        fire:sum('fire'),economic:sum('economic'),present:sum('present')}
    })
    const passes=[]
    for(const [i,r]of table.slice(2).entries()){
      const base=table[i],rest=table.filter(t=>t!==r)
      r.lead=r.growth/Math.max(...rest.map(t=>t.growth))-1
      r.gates={contact:r.economic>0&&r.arrivals>0,growth:r.lead>0,
        income:r.tail>Math.max(...rest.map(t=>t.tail)),floor:r.weakest>=base.weakest&&r.floor>=base.floor,
        survival:r.lost<=base.lost}
      if(Object.values(r.gates).every(Boolean))passes.push(r.version)
    }
    return {seed,table,passes}
  })
  const repeat=versions.slice(2).filter(v=>maps.every(m=>m.passes.includes(v)))
  return {maps,repeat,byTwenty:repeat.filter(v=>maps.every(m=>m.table.find(r=>r.version===v).lead>=.2-1e-12)),rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('picket-lock.json',plan())
module.exports={apply,build,plan,costs,roster,summarize}

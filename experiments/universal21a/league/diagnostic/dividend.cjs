'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {hash}=require('../four/map.cjs')
const pool=require('./pool.cjs')
const masters=require('./masters.cjs')
const seeds=[721767551,676751674]
function select(maps){
  assert.equal(maps.length,2)
  const total=(version,k)=>maps.reduce((sum,m)=>sum+m.table.find(r=>r.version===version)[k],0)
  return ['Corsair','Picket','Wing'].sort((a,b)=>total(b,'growth')-total(a,'growth')||
    total(b,'tail')-total(a,'tail')||a.localeCompare(b))[0]
}
function adjust(template,adaptive){
  const {from}=template,m={...template.m}
  if(adaptive)m.dividend=fs.readFileSync(require.resolve('./dividend-policy.js'),'utf8').replaceAll('\r\n','\n')
  for(const k of ['infra','he_infra']){
    const marker="require('desk').growth(level,true)"
    assert.equal(m[k].split(marker).length,2)
    m[k]=m[k].replace(marker,adaptive?"require('dividend').target(level,extensions.length)":"require('desk').growth(level,false)")
  }
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return {m,id,from}
}
function roster(chosen){
  const g=masters.finalists(),t=g[chosen],ref=require('./masters-lock.json')[0]
  assert(['Wing','Picket','Corsair'].includes(chosen))
  for(const v of ['C',chosen])assert.equal(g[v].id,ref.normalized[ref.versions.indexOf(v)])
  return {C:g.C,[chosen]:t,Eight:adjust(t,false),Dividend:adjust(t,true)}
}
let active
function finalists(){
  if(active)return active
  const r=require('./masters-results.json')
  assert.deepEqual(masters.summarize(r.rows).maps,r.maps)
  return active=roster(select(r.maps))
}
function build(seed,rotation,group=finalists()){
  const {r,job}=pool.build(seed,rotation,Object.keys(group),group)
  r.league.variant='Dividend'
  job.id=['Dividend',seed,rotation,job.ticks].join('-')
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
function tracker(){
  const seen=new Set(),stats=Array.from({length:4},()=>({spawn:0,orders:0,big:0,bigSpend:0,war:0,peak:0}))
  return function({tick,all,mem,owner,C,switchI}){
    for(const c of all){
      if(c.type!=='creep'||!c.spawning||seen.has(c._id))continue
      const i=owner(c)
      if(i<0)continue
      seen.add(c._id)
      const cost=c.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0),s=stats[i]
      s.spawn+=cost;s.orders++;s.peak=Math.max(s.peak,cost)
      if(cost>700){
        s.big++;s.bigSpend+=cost;s.firstBig??=tick
        if(c.body.some(p=>p.type===C.RANGED_ATTACK||p.type===C.ATTACK))s.war++
      }
    }
    if(tick===1||tick%50===0)for(const [i,m]of mem.entries()){
      switchI.league[i].dividend={...stats[i],...m.dividend}
    }
  }
}
function costs(d,i){
  const f=d.frames.at(-1),s=f.switchI.league[i].dividend
  assert.equal(s.spawn,f.cost[i].spawn)
  const ext=f.ledger[i].extensionValue/3000
  if(d.players[i].version==='Eight')assert(ext<=8&&s.big===0)
  return {...masters.costs(d,i),receipts:s,ext,build:f.cost[i].build}
}
function summarize(rows,versions=Object.keys(finalists())){
  const out=masters.summarize(rows,versions,seeds)
  for(const m of out.maps){
    for(const r of m.table){
      const group=rows.filter(s=>s.seed===m.seed&&s.version===r.version)
      for(const k of ['big','bigSpend','war','spawn'])r[k]=group.reduce((n,s)=>n+s.receipts[k],0)/4
      for(const k of ['build','ext'])r[k]=group.reduce((n,s)=>n+s[k],0)/4
    }
    const base=m.table[1]
    for(const r of m.table.slice(2)){
      r.gates.parent=r.lost<=base.lost&&r.floor>=base.floor&&r.weakest>=base.weakest
      r.gates.trigger=r.version==='Eight'?base.ext>8:rows.some(s=>s.seed===m.seed&&s.version==='Dividend'&&s.receipts.first&&s.receipts.big)
      if(!r.gates.parent||!r.gates.trigger)m.passes=m.passes.filter(v=>v!==r.version)
    }
  }
  out.repeat=out.repeat.filter(v=>out.maps.every(m=>m.passes.includes(v)))
  out.byTwenty=out.byTwenty.filter(v=>out.repeat.includes(v))
  return out
}
if(require.main===module)pool.saveOnce('dividend-lock.json',plan())
module.exports={plan,select,roster,build,summarize,tracker,costs,finalists}

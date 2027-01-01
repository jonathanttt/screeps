'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs'),pool=require('./pool.cjs'),masters=require('./masters.cjs')
const seeds=[291759710,213873090]
let active
function roster(){
  if(active)return active
  const {C,Eight,Dividend}=require('./dividend.cjs').finalists()
  const {from}=Dividend
  const m={...Dividend.m}
  const relief=require('./relief.cjs').roster().Relief.m
  assert.equal(from,require('./relief.cjs').roster().Relief.from)
  for(const key of ['relief','jControl','iCampaign'])m[key]=relief[key]
  m.lifeline=fs.readFileSync(require.resolve('./lifeline-policy.js'),'utf8').replaceAll('\r\n','\n')
  for(const key of ['u18adaptive','he_u18adaptive']){
    const target='supply.plan({ sp, workers, trucks, seats, bays, stores, need, flows })'
    assert.equal(m[key].split(target).length,2)
    if(key==='he_u18adaptive'){
      assert.equal(m[key].split('!war?.restart && scaled &&').length,2)
      m[key]=m[key].replace('!war?.restart && scaled &&','!war?.restart && (scaled || controller.level>=3) &&')
    }
    m[key]=m[key].replace(target,"("+target+" || require('lifeline')(sp,workers,trucks,seats,bays,stores,flows,war))")
  }
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return active={C,Eight,Dividend,Lifeline:{from,m,id}}
}
function build(seed,rotation){
  const group=roster()
  const {r,job}=pool.build(seed,rotation,Object.keys(group),group)
  r.league.variant='Lifeline'
  job.id=['Lifeline',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const baseline=require('./dividend-lock.json')[0]
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.deepEqual(j.normalized.slice(0,3),[0,2,3].map(k=>baseline.normalized[k]))
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function tracker(i){
  let handoffs=0,energy=0,firstPaid=null,workTicks=0,dryTicks=0
  const starts=new Set()
  return ({tick,mem,all,owner,C,logs,switchI,result})=>{
    const m=mem[i],a=m.lifeline
    const room=result.rooms[result.players[i].room]
    const workers=new Set()
    for(const c of all){
      if(c.type!=='creep'||c.room!==room||owner(c)!==i)continue
      const unit=m.creeps?.[c.name]
      if(c.spawning&&unit?.relief)starts.add(c._id)
      if(c.spawning||!['u','w'].includes(unit?.role))continue
      workers.add(c._id)
      workTicks++
      if(!c.store?.energy)dryTicks++
    }
    if(a?.at===tick){
      const log=logs[result.players[i].room]
      for(const {event,objectId,data}of Array.isArray(log)?log:JSON.parse(log||'[]')){
        if(event!==C.EVENT_TRANSFER||objectId!==a.vehicle||!workers.has(data.targetId)||data.resourceType!=='energy')continue
        handoffs++
        energy+=data.amount
        firstPaid??=tick
      }
    }
    if(tick===1||tick%50===0)switchI.league[i].lifeline={
      first:a?.first??null,assigned:a?.assigned||0,low:a?.low||0,shortage:a?.shortage||0,
      starts:starts.size,handoffs,energy,firstPaid,workTicks,dryTicks}
  }
}
function costs(d,i){
  const base=require('./dividend.cjs').costs(d,i)
  const a=d.frames.at(-1).switchI.league[i].lifeline
  if(d.players[i].version==='Lifeline'){
    assert(a&&a.assigned>=a.handoffs&&a.assigned>=a.low)
    base.supplyAudit=a
  }
  return base
}
function summarize(rows){
  const out=masters.summarize(rows,Object.keys(roster()),seeds)
  for(const m of out.maps){
    const parent=m.table[2],next=m.table[3]
    const group=rows.filter(r=>r.version==='Lifeline'&&r.seed===m.seed)
    const total=k=>group.reduce((s,r)=>s+r.supplyAudit[k],0)
    m.supply=Object.fromEntries(['assigned','low','shortage','handoffs','energy','starts','dryTicks','workTicks'].map(k=>[k,total(k)]))
    next.gates.parent=next.weakest>=parent.weakest&&next.floor>=parent.floor&&next.lost<=parent.lost
    next.gates.trigger=m.supply.energy>0
    if(!next.gates.parent||!next.gates.trigger)m.passes=m.passes.filter(v=>v!=='Lifeline')
  }
  out.repeat=out.repeat.filter(v=>out.maps.every(m=>m.passes.includes(v)))
  out.byTwenty=out.byTwenty.filter(v=>out.repeat.includes(v))
  return out
}
if(require.main===module)pool.saveOnce('lifeline-lock.json',plan())
module.exports={build,plan,roster,tracker,costs,summarize}

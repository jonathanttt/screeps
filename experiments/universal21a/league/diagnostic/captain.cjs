'use strict'
const assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const {build:policy}=require('../../v22/pressure/trials.cjs')
const {home}=require('../../v22/pressure/lab/world.cjs')
const seeds=[987183795,386749707]
const versions=['RallyFix','Rally4','Civil','Captain']
// A nearby escort can protect a healthy worker outside enemy range.
// Require LOS in the same room, an active ranged response this tick,
// no immediate incoming fire and just one credible pursuer. Do not
// override route closures, home recalls or reserved/protected orders.
function screen(c,enemies,allies,rangeAttack,melee){
  if(c.hits<.8*c.hitsMax||c.fatigue||!['rm','rc'].includes(c.memory.role))return false
  let focus=null
  for(const h of enemies){
    if(h.spawning)continue
    const ranged=h.getActiveBodyparts(rangeAttack),attack=h.getActiveBodyparts(melee)
    if(!ranged&&!attack)continue
    const gap=c.pos.getRangeTo(h)-(ranged?3:1)
    if(gap>3)continue
    if(gap<=0||focus)return false
    focus=h
  }
  if(!focus||focus.getActiveBodyparts('heal'))return false
  const power=focus.getActiveBodyparts(rangeAttack)+3*focus.getActiveBodyparts(melee)
  return allies.some(a=>!a.spawning&&a.memory.role==='intercept'&&a.hits>=.7*a.hitsMax&&
    a.pos.getRangeTo(c)<=3&&a.pos.getRangeTo(focus)<=3&&a.getActiveBodyparts(rangeAttack)>=power)
}
function scoped(base,escort){
  const m={...base}
  const where='    if(!order||c.spawning)continue'
  assert.equal(m.commands.split(where).length,2)
  m.commands=m.commands.replace(where,where+`
    if(c.memory.role==='intercept'){
      if(order.order!=='work'){
        const log=Memory.commandAudit||(Memory.commandAudit={})
        log[order.order]=(log[order.order]||0)+1
        order.action='campaign'
      }
      continue
    }
    if(c.memory.coveredAt===Game.time&&order.order==='flee'&&!order.immediate){
      const log=Memory.commandAudit||(Memory.commandAudit={})
      log.kept=(log.kept||0)+1
      order.action='covered'
      continue
    }`)
  if(escort)for(const k of ['u18remote','he_u18remote']){
    const hook="  const intercepted=foes.some(e=>armed(e)&&e.pos.inRangeTo(c,e.getActiveBodyparts(RANGED_ATTACK)?5:2))"
    assert.equal(m[k].split(hook).length,2)
    m[k]=m[k].replace(hook,`  const danger=foes.some(e=>armed(e)&&e.pos.inRangeTo(c,e.getActiveBodyparts(RANGED_ATTACK)?6:4))
  if(danger&&c.room.name!==home&&(${screen.toString().replaceAll('\r\n','\n')})(c,foes,c.room.find(FIND_MY_CREEPS),RANGED_ATTACK,ATTACK)){
    m.coveredAt=Game.time
    const log=Memory.commandAudit||(Memory.commandAudit={})
    log.cover=(log.cover||0)+1
  }
  const intercepted=m.coveredAt!==Game.time&&foes.some(e=>armed(e)&&e.pos.inRangeTo(c,e.getActiveBodyparts(RANGED_ATTACK)?5:2))`)
  }
  return m
}
let templates
function roster(){
  if(templates)return templates
  const base=policy('Rally4')
  const scripts=[policy('Rally'),base,scoped(base,false),scoped(base,true)]
  templates=Object.fromEntries(scripts.map((m,k)=>{
    const id=hash(Object.fromEntries(Object.entries(m).map(([key,s])=>[key,s.replaceAll(home,'*')])))
    return [versions[k],{m,id,from:home}]
  }))
  return templates
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Captain'
  job.id=['Captain',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const joint=require('./joint-lock.json')[0]
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.deepEqual(j.normalized.slice(0,2),joint.normalized.slice(2))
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
      const sum=k=>seats.reduce((s,r)=>s+(r.commandAudit[k]||0),0)
      return {version,growth:avg('growth'),weakest:Math.min(...seats.map(r=>r.growth)),
        tail:avg('tail'),delivery:avg('delivered'),upgrades:avg('upgrades'),lost:-avg('survival'),
        fight:sum('fight'),flee:sum('flee'),hold:sum('hold'),kept:sum('kept'),cover:sum('cover')}
    })
    const [original,all,civil,guard]=table
    const passes=table.slice(2).filter(r=>r.growth>Math.max(original.growth,all.growth)&&
      r.tail>Math.max(original.tail,all.tail)&&r.weakest>=original.weakest&&r.lost<=original.lost&&
      r.fight+r.flee+r.hold>0&&(r!==guard||r.cover>0)).map(r=>r.version)
    return {seed,table,passes}
  })
  return {maps,repeat:versions.filter(v=>maps.every(m=>m.passes.includes(v))),rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('captain-lock.json',plan())
module.exports={build,plan,screen,scoped,summarize,roster}

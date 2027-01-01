'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {hash}=require('../four/map.cjs'),pool=require('./pool.cjs')
const seeds=[654740313,268756969]
const read=k=>fs.readFileSync(require.resolve('./'+k+'-policy.js'),'utf8').replaceAll('\r\n','\n')
let cache
function challenger({from,m:old}){
  const m={...require('./muster-plan.cjs').patch(old),anchor:read('anchor'),control:read('control')}
  for(const k of ['u18remote','he_u18remote']){
    const edit=(a,b)=>{
      assert.equal(m[k].split(a).length,2,a)
      m[k]=m[k].replace(a,()=>b)
    }
    edit(' confirm(sp,state)\n',` Memory.muster||={enabled:true,relieved:0,restored:0,idle:0}
 const ctl=Memory.control||={bids:0,paid:0,rest:{},held:{},loss:{},pause:0,restore:0,rescues:0,divert:0}
 confirm(sp,state)\n`)
    edit(' if(a.lease)require',` require('anchor').confirm(Memory.control,a)
 if(a.lease)require`)
    edit("require('muster')(units,WORK,Memory.muster,c=>{",`require('muster')(units,WORK,Memory.muster,c=>{
   require('anchor').record(ctl,c,now)`)
    edit('  info.value=best',`  if(info.reserved)ctl.held[name]=now
  if(ready&&policy==='open'&&reach&&cap>=650&&
    !sp.spawning&&sp.room.energyAvailable>=650&&!j.hold&&!j.floor&&!j.coverBid&&
    healthy('c')>=2&&healthy('u')&&j.work>=8&&state.delivered-state.reinvest>=650){
    require('anchor').dispute({name,room,info,team,now,all,guard,power,bids})
  }
  info.value=best`)
    const rotate=" s.reassigned=recall?0:require('lanes').rotate(home,units,groups,fleet,bids,E)"
    edit(rotate,` require('anchor').price(ctl,groups,bids,state,now)
 const available=units.filter(c=>c.memory.role==='rc'&&ctl.loss[c.memory.line]?.action==='pause'&&c.room.name===home&&!c.store[E])
   .map(c=>[c,c.memory.line])
`+rotate+`
 for(const [c,old] of available)if(c.memory.line!==old){
   ctl.divert++
   ctl.last={at:now,room:c.memory.target,action:'divert'}
 }`)
    edit('lease:next.lease,bundle:!!next.bundle','restore:!!next.restore,lease:next.lease,bundle:!!next.bundle')
  }
  for(const k of ['u18remote','he_u18remote','anchor','muster','control'])new Function('module','require',m[k])
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return {from,id,m}
}
function roster(){
  if(cache)return cache
  const {Dividend,Harbor,Pace}=require('./pace.cjs').roster()
  return cache={Dividend,Pace,Harbor,Anchor:challenger(Harbor)}
}
function build(seed,rotation){
  const group=roster(),{r,job}=pool.build(seed,rotation,Object.keys(group),group)
  r.league.variant='Anchor'
  job.id=['Anchor',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(i=>build(seed,i).job))
  const previous=require('./pace-lock.json')[0]
  for(const job of jobs){
    assert.equal(job.ticks,20000)
    assert.deepEqual(job.normalized,jobs[0].normalized)
    assert.equal(job.terrain,jobs.find(r=>r.seed===job.seed).terrain)
    for(const [i,id] of job.versions.slice(0,3).entries())assert.equal(job.normalized[i],previous.normalized[previous.versions.indexOf(id)])
  }
  for(const seed of seeds)for(let k=0;k<4;k++)assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function tracker(){
  const blocked=[0,0,0,0],seen=new Set(),starts=[0,0,0,0]
  return ({all,owner,tick,mem,switchI})=>{
    for(const c of all)if(c.type==='creep'&&c.spawning&&!seen.has(c._id)){
      seen.add(c._id)
      const i=owner(c)
      if(mem[i]?.creeps?.[c.name]?.role==='rv')starts[i]++
    }
    for(const [i,m] of mem.entries()){
      const s=m.v13eStatus?.remote
      if(s?.tick===tick)for(const l of s.fleetD||[])if(l.miners&&!l.work)blocked[i]++
      if(tick!==1&&tick%50)continue
      const a=m.control||{}
      switchI.league[i].anchor={blocked:blocked[i],starts:starts[i],relieved:m.muster?.relieved||0,
        pause:a.pause||0,restore:a.restore||0,rescues:a.rescues||0,divert:a.divert||0,
        bids:a.bids||0,paid:a.paid||0,last:a.last?{...a.last}:null}
    }
  }
}
function costs(d,i){
  const f=d.frames.at(-1),anchor=f.switchI.league[i].anchor
  assert(anchor.paid<=anchor.starts&&anchor.bids>=anchor.paid)
  return {...require('./wing.cjs').costs(d,i),truckSpend:f.cost[i].remoteCars,anchor}
}
function summarize(rows){
  const out=require('./masters.cjs').summarize(rows,Object.keys(roster()),seeds)
  for(const map of out.maps){
    const c=map.table[3],legs=rows.filter(r=>r.seed===map.seed&&r.version===c.version)
    c.gates.parent=map.table.slice(0,3).every(p=>c.weakest>=p.weakest&&c.floor>=p.floor&&c.lost<=p.lost)
    c.gates.active=legs.some(r=>r.anchor.relieved)&&legs.some(r=>r.anchor.paid)
    if(!c.gates.parent||!c.gates.active)map.passes=map.passes.filter(v=>v!==c.version)
  }
  out.repeat=out.repeat.filter(v=>out.maps.every(m=>m.passes.includes(v)))
  out.byTwenty=out.byTwenty.filter(v=>out.repeat.includes(v))
  return out
}
if(require.main===module)pool.saveOnce('anchor-lock.json',plan())
module.exports={build,plan,seeds,roster,challenger,tracker,costs,summarize}

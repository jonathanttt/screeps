'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {hash}=require('../four/map.cjs'),pool=require('./pool.cjs'),life=require('./lifeline.cjs')
const seeds=[658942219,159207163]
function challenger(ref){
  const {from}=ref
  const m={...ref.m,landing:fs.readFileSync(require.resolve('./landing-policy.js'),'utf8').replaceAll('\r\n','\n')}
  for(const key of ['u18remote','he_u18remote']){
    const mark='function unload(c,sp,locals){'
    assert.equal(m[key].split(mark).length,2)
    m[key]=m[key].replace(mark,mark+"\n  if(require('landing')(c,sp,obstacle))return")
  }
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return {from,id,m}
}
function rivals(maps){
  assert.equal(maps.length,2)
  const total=(name,key)=>maps.reduce((s,m)=>s+m.table.find(t=>t.version===name)[key],0)
  return ['C','Eight','Dividend'].sort((a,b)=>total(b,'growth')-total(a,'growth')||
    total(b,'tail')-total(a,'tail')||a.localeCompare(b)).slice(0,2)
}
let cache
function roster(){
  if(cache)return cache
  const group=life.roster(),r=require('./lifeline-results.json')
  assert.deepEqual(life.summarize(r.rows).maps,r.maps)
  const [a,b]=rivals(r.maps)
  return cache={[a]:group[a],[b]:group[b],Lifeline:group.Lifeline,Landing:challenger(group.Lifeline)}
}
function build(seed,rotation){
  const group=roster(),{r,job}=pool.build(seed,rotation,Object.keys(group),group)
  r.league.variant='Landing'
  job.id=['Landing',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const baseline=require('./lifeline-lock.json')[0]
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    for(let k=0;k<3;k++)assert.equal(j.normalized[k],baseline.normalized[baseline.versions.indexOf(j.versions[k])])
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
// Identify a loaded home entry and an immediate reverse crossing by the
// same truck. A bounced load is still in transit, not a permanent loss.
function tracker(){
  let prev=new Map(),last=0
  const sums=Array.from({length:4},()=>({entries:0,cargo:0,bounces:0,back:0,
    moves:0,cleared:0,first:null,firstBack:null}))
  return ({tick,gameTime=tick,all,mem,owner,result,switchI,edgeWatch})=>{
    assert.equal(tick,++last)
    const next=new Map()
    for(const c of all){
      if(c.type!=='creep'||c.spawning)continue
      const i=owner(c),m=mem[i]?.creeps?.[c.name]
      if(m?.role!=='rc')continue
      const inside=c.room===result.rooms[result.players[i].room],qty=c.store?.energy||0
      const a=prev.get(c._id),b={inside,qty,entered:false,x:c.x,y:c.y,room:c.room}
      next.set(c._id,b)
      if(!a)continue
      const s=sums[i]
      if(inside&&!a.inside&&qty){
        b.entered=true
        s.entries++
        s.cargo+=qty
      }
      if(a.entered&&!inside&&qty){
        if(edgeWatch?.seat===i)edgeWatch.bounce(c,m,gameTime,a,mem[i].v13eStatus?.decision?.remote)
        s.bounces++
        s.back+=Math.min(qty,a.qty)
        s.firstBack??=tick
      }
      // Stored intent time is absolute. Keep report timestamps relative to the fork.
      if(m.steppedAt===gameTime){
        s.moves++
        s.first??=tick
        if(inside&&c.x>0&&c.x<49&&c.y>0&&c.y<49)s.cleared++
      }
    }
    prev=next
    if(tick===1||tick%50===0)for(const [i,s]of sums.entries())
      switchI.league[i].landing={...s}
  }
}
function costs(d,i){
  const f=d.frames.at(-1),a=f.switchI.league[i].landing
  assert(a&&a.cargo<=f.flow[i].inbound&&a.back<=f.flow[i].outbound&&a.back<=a.cargo)
  assert(a.bounces<=a.entries&&a.cleared<=a.moves)
  if(d.players[i].version!=='Landing')assert.equal(a.moves,0)
  return {...require('./wing.cjs').costs(d,i),crossing:a,truckSpend:f.cost[i].remoteCars,outbound:f.flow[i].outbound}
}
function summarize(rows){
  const out=require('./masters.cjs').summarize(rows,Object.keys(roster()),seeds)
  for(const map of out.maps){
    for(const row of map.table){
      const arms=rows.filter(r=>r.seed===map.seed&&r.version===row.version)
      const sum=k=>arms.reduce((n,r)=>n+r.crossing[k],0)
      row.traffic=Object.fromEntries(['entries','cargo','bounces','back','moves','cleared'].map(k=>[k,sum(k)]))
      row.traffic.truckSpend=arms.reduce((n,r)=>n+r.truckSpend,0)/4
      row.traffic.outbound=arms.reduce((n,r)=>n+r.outbound,0)
    }
    const p=map.table[2],c=map.table[3],a=p.traffic,b=c.traffic
    c.gates.parent=c.floor>=p.floor&&c.weakest>=p.weakest&&c.lost<=p.lost
    c.gates.trigger=b.cleared>0&&a.cargo>0&&b.cargo>0&&b.back*a.cargo<a.back*b.cargo
    if(!c.gates.parent||!c.gates.trigger)map.passes=map.passes.filter(v=>v!=='Landing')
  }
  out.repeat=out.repeat.filter(v=>out.maps.every(m=>m.passes.includes(v)))
  out.byTwenty=out.byTwenty.filter(v=>out.repeat.includes(v))
  return out
}
if(require.main===module)pool.saveOnce('landing-lock.json',plan())
module.exports={seeds,build,plan,roster,tracker,costs,summarize,challenger,rivals}

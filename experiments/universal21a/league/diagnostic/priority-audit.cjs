'use strict'
// Offline upper bound on the relevance of learning who leads. Reconstruct
// only loaded contacts observable before each real order. Timing, collision,
// affordability of additional scouts and damage are deliberately not inferred.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs'),{sample}=require('./reach-report.cjs')
const {visible,leader}=require('./rivalry.cjs')
function contacts(frames,homes,s,t){
  const last=new Map()
  for(let k=Math.ceil(t/50)-1;k>=0&&frames[k].tick>=t-165;k--){
    const f=frames[k]
    if(f.tick>=t)continue
    const rooms=new Map()
    for(const [i,r,e] of visible(f,s,homes).traffic){
      if(last.has(r))continue
      if(!rooms.has(r))rooms.set(r,new Set())
      if(e>=70)rooms.get(r).add(i)
    }
    // An observation of a now empty room invalidates a stale convoy.
    for(const [i,r] of f.creeps)if(i===s&&!homes.includes(r)&&!last.has(r))
      last.set(r,rooms.get(r)||new Set())
  }
  return last
}
function inspect(job,d){
  assert.deepEqual(d.players.map(p=>p.hash),job.hashes)
  const s=job.seat,homes=d.players.map(p=>p.room),others=job.roles.slice(0,3)
  const champion=leader(others.map(index=>({index,pts:sample(d,index,job.ticks).score})),'pts')
  assert.notEqual(champion,null)
  const counts={orders:0,known:0,same:0,available:0,redirect:0,trailing:0,unseen:0}
  const stages=[0,1,2,3].map(()=>({...counts}))
  for(const o of d.pursuit.orders){
    if(!o.press)continue
    assert.equal(o.cost,200)
    const k=Math.ceil(o.tick/5000)-1,c=stages[k],seen=contacts(d.frames,homes,s,o.tick)
    const dest=d.rooms.indexOf(o.target)
    assert(dest>=0)
    c.orders++
    const at=seen.get(dest)||new Set()
    if(at.size)c.known++
    const any=Array.from(seen.values()).some(set=>set.has(champion))
    if(!any){c.unseen++;continue}
    c.available++
    if(at.has(champion))c.same++
    else{
      c.redirect++
      if(at.size)c.trailing++
    }
  }
  for(const x of stages)for(const k in counts)counts[k]+=x[k]
  assert.equal(counts.available,counts.same+counts.redirect)
  assert.equal(counts.orders,counts.available+counts.unseen)
  return {index:job.index,variant:job.variant,champion:d.players[champion].version,counts,stages}
}
function audit(){
  const list=['Dry','DryWindow'].flatMap(v=>require('./pursuit-'+v+'-lock.json'))
  return list.map(j=>inspect(j,validate(j,read(file(j.id)),true)))
}
if(require.main===module){
  const rows=audit()
  fs.writeFileSync(path.join(__dirname,'priority-results.json'),JSON.stringify(rows)+'\n')
  console.table(rows.map(g=>({i:g.index,v:g.variant,champion:g.champion,...g.counts})))
}
module.exports={inspect,contacts,audit}

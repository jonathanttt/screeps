'use strict'
// Compare simultaneous dates, not two different RCL3 arrival ticks. This
// matches the home tile, not the world state or the opponents' decisions.
const assert=require('node:assert/strict')
const path=require('node:path')
const {measures}=require('../../v22/publish.cjs')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
function pair(a,b){
  assert(a.version==='Lifeline'&&b.version==='Dividend')
  for(const key of ['home','seed','seat','limit'])assert.equal(a[key],b[key])
  assert.notEqual(a.rotation,b.rotation)
  const cut=Math.min(a.rcl3??Infinity,b.rcl3??Infinity)
  const k=a.samples.findLastIndex(f=>f.tick<cut)
  assert(k>=0)
  const early=a.samples[k],ref=b.samples[k]
  assert.equal(early.tick,ref.tick)
  assert(early.rcl<3&&ref.rcl<3)
  const delta=(u,v)=>Object.fromEntries(['score','delivered','upgrades','spawn','military']
    .map(key=>[key,u[key]-v[key]]))
  const before=delta(early,ref)
  const end=delta(a.samples.at(-1),b.samples.at(-1))
  const after=Object.fromEntries(Object.keys(end).map(key=>[key,end[key]-before[key]]))
  return {seed:a.seed,home:a.home,seat:a.seat,rotation:a.rotation,other:b.rotation,
    tick:early.tick,rcl3:a.rcl3,otherRcl3:b.rcl3,before,after,end}
}
function build(seed){
  const grouped=[]
  for(const job of require('./lifeline-lock.json').filter(j=>!seed||j.seed===seed)){
    const d=read(path.join(__dirname,'results',job.id+'.json.gz'))
    validate(job,d,true)
    for(const role of [2,3]){
      const seat=job.roles[role],p=d.players[seat]
      const samples=d.frames.map((f,k)=>{
        const {score,delivered,upgrades,spawn,military,rcl}=measures(d.frames,k,seat)
        return {tick:f.tick,score,delivered,upgrades,spawn,military,rcl}
      })
      assert.equal(samples.at(-1).tick,d.limit)
      grouped.push({version:p.version,seed:d.seed,seat,limit:d.limit,rotation:job.rotation,
        home:d.rooms[p.room],rcl3:p.milestones.rcl3??null,samples})
    }
  }
  const rows=grouped.filter(a=>a.version==='Lifeline').map(a=>pair(a,grouped.find(b=>
    b.version==='Dividend'&&a.seed===b.seed&&a.seat===b.seat)))
  assert.equal(rows.length,seed?4:8)
  return rows
}
if(require.main===module)require('./pool.cjs').saveOnce('lifeline-opening.json',build())
module.exports={pair,build}

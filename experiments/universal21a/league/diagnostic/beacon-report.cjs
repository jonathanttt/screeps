'use strict'
// The rotating snapshots are a what-if with synthetic sight and no cost,
// never passed to a contestant. Natural and hypothetical runs see the same
// loaded contacts from before each order. Absence of a contact does not
// imply an empty room between samples.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs'),{file}=require('./pursuit.cjs')
const {visible,leader}=require('./rivalry.cjs'),{validate}=require('../four/publish.cjs')
const {contacts}=require('./priority-audit.cjs'),{update,pick}=require('./beacon-policy.js')
const {sample}=require('./reach-report.cjs'),{CONTROLLER_LEVELS}=require('@screeps/common/lib/constants')
function observations(job,d){
  const s=job.seat,homes=d.players.map(p=>p.room),rivals=homes.map((_,i)=>i).filter(i=>i!==s)
  const plans=['natural','cycle0','cycle1','cycle2'].map(mode=>({mode,book:Object.create(null),points:[]}))
  for(const frame of d.frames){
    const t=frame.tick
    const view=visible(frame,s,homes)
    for(const [ix,plan] of plans.entries()){
      for(const [i,level,progress] of view.controllers)update(plan.book,'p'+i,level,progress,t,CONTROLLER_LEVELS)
      if(ix&&t%500===0){
        const id=rivals[(t/500+ix-1)%rivals.length],f=frame.scores[id]
        update(plan.book,'p'+id,f.rcl,f.progress,t,CONTROLLER_LEVELS)
      }
      const target=pick(plan.book,t)
      plan.points.push(target==null?null:Number(target.slice(1)))
    }
  }
  const entries=d.pursuit.orders.filter(o=>o.press).map(o=>{
    const k=Math.ceil(o.tick/50)-1,seen=contacts(d.frames,homes,s,o.tick)
    return {k,tick:o.tick,dest:d.rooms.indexOf(o.target),seen}
  })
  return {plans,entries}
}
function review(job,d){
  const {plans,entries}=observations(job,d)
  const rivals=job.roles.slice(0,3)
  const strongest=leader(rivals.map(index=>({index,pts:sample(d,index,job.ticks).score})),'pts')
  assert.notEqual(strongest,null)
  const results=plans.map(({mode,points})=>{
    const m={mode,classified:0,correct:0,changes:0,gains:0,missed:0,hits:0}
    for(const {k,dest,seen} of entries){
      const priority=points[k],current=seen.get(dest)||new Set()
      if(current.has(strongest))m.hits++
      if(priority===null)continue
      m.classified++
      if(priority===strongest)m.correct++
      if(current.has(priority))continue
      // Only hypothetical order changes with a single known carrier owner
      // as destination. Do not choose the best room with hindsight.
      if(!Array.from(seen.values()).some(g=>g.has(priority)&&g.size===1))continue
      m.changes++
      if(current.has(strongest)&&priority!==strongest)m.missed++
      if(!current.has(strongest)&&priority===strongest)m.gains++
    }
    m.net=m.gains-m.missed
    return m
  })
  return {variant:job.variant,index:job.index,orders:entries.length,results}
}
function run(variants=['Dry','DryWindow']){
  return variants.flatMap(v=>require('./pursuit-'+v+'-lock.json')).map(j=>{
    const d=validate(j,read(file(j.id)),true)
    assert.deepEqual(d.players.map(p=>p.hash),j.hashes)
    return review(j,d)
  })
}
module.exports={observations,review,run}
if(require.main===module){
  const rows=run()
  fs.writeFileSync(path.join(__dirname,'beacon-results.json'),JSON.stringify({selected:rows,historical:run(['Long','Greed','Clear'])})+'\n')
  console.table(rows[0].results.map(({mode},i)=>{
    const sum=k=>rows.reduce((n,g)=>n+g.results[i][k],0)
    return {mode,...Object.fromEntries(Object.keys(rows[0].results[0]).filter(k=>k!=='mode').map(k=>[k,sum(k)]))}
  }))
}

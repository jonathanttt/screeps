'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {report}=require('./shift-report.cjs'),{file}=require('./shift-run.cjs')
const {hash}=require('../four/map.cjs')
function cadence(index){
 const modes=index===4?['Shift','ShiftRepeat','Cadence','CadenceRepeat']:['Shift','Cadence']
 const row=report(index,modes)
 row.list=row.list.map(v=>{
   const g=require(file(index,v.mode)),a=g.leg.assignments
   const first=a.find(o=>o.shift?.advance)
   const sooner=v.hired.filter(t=>a.find(o=>o.t===t)?.shift?.advance)
   const {mode,code,hired,net,remote,upgrades,spawn,army,margin,top,gap,work,dry}=v
   return {mode,code,hired,firstAdvance:first?{t:first.t,bid:first.shift}:null,sooner,net,remote,upgrades,spawn,army,margin,top,gap,work,dry,
     mined:g.mined[g.seat],milestones:g.frames.map(f=>[f.t,f.stats[g.seat].delivered,f.stats[g.seat].upgrades])}
 })
 return row
}
function freight(index){
 const modes=index===3?['Shift','Credit','Window']:['Shift','Credit']
 const row=report(index,modes)
 row.list=row.list.map(v=>{
   const g=require(file(index,v.mode)),r=g.leg.receipts
   const {mode,code,net,remote,upgrades,spawn,army,margin,top,gap}=v
   const orders=r?.rows
   if(orders)for(const q of orders)assert(g.leg.births.some(b=>b.role===q.role&&b.t===q.t&&b.cost===q.cost))
   const small=g.leg.births.filter(o=>o.role==='rc'&&o.cost===100)
   return {mode,code,net,remote,upgrades,spawn,army,margin,top,gap,small:small.length,
     history:r?.history,orders:orders?.filter(o=>o.reason==='package'),mined:g.mined[g.seat]}
 })
 return row
}
function invoice(){
 const index=3,ref=require(file(index,'Shift'))
 const {r,job}=require('./pursuit.cjs').build(index,'Charter')
 const base=require('./sentry.cjs').patch(r.modules[job.seat],'Medic')
 const list=['Shift','Dispatch','Credit','Joint'].map(mode=>{
   const run=require('./scratch/charter/seat3/14000-Dispatch-'+mode+'.json')
   for(const key of ['engine','seed','players','slot','seat','initial','digest'])assert.deepEqual(run[key],ref[key])
   assert.equal(run.code,hash(require('./spawn-slot.cjs').patch(base,mode)))
   assert.equal(run.horizon,250)
   assert.equal(run.endTime,14251)
   assert.deepEqual(run.frames[0],ref.frames[0])
   const {rows,history}=run.leg
   const frame=run.frames.at(-1)
   assert.equal(frame.t,250)
   const us=frame.stats[run.seat]
   const charges=rows.reduce((n,o)=>n+o.cost,0)
   assert.equal(charges,Object.values(history).reduce((n,o)=>n+o.expense,0))
   const cars=rows.filter(o=>o.role==='rc')
   const tiny=cars.filter(o=>o.cost===100&&o.reason==='package')
   const early=tiny.filter(o=>o.redirect&&o.redirect.t<=o.ready+1)
   return {mode,code:run.code,orders:rows,history,charges,cars:cars.length,tiny:tiny.length,early:early.length,
     delivered:us.delivered,net:us.net,upgrades:us.upgrades,spawn:us.spawn}
 })
 return {index,engine:ref.engine,seed:ref.seed,digest:ref.digest,slot:ref.slot,horizon:250,list}
}
if(require.main===module){
 const data={seats:[3,4,7].map(cadence),audit:invoice(),freight:[3,4,7].map(freight)}
 for(const r of data.seats)console.table(r.list.map(v=>[r.index,v.mode,v.firstAdvance?.t,v.sooner.join(','),v.net,v.remote,v.upgrades,v.margin,v.gap]))
 console.table(data.audit.list.map(v=>[v.mode,v.tiny,v.early,v.charges,v.delivered,v.net,v.upgrades]))
 fs.writeFileSync(path.join(__dirname,'cadence-results.json'),JSON.stringify(data,null,2)+'\n')
}
module.exports={cadence,invoice,freight}

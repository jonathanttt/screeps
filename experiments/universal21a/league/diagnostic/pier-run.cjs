'use strict'
const path=require('node:path'),assert=require('node:assert/strict')
const {watch:observe}=require('./shift-trace.cjs')
const {run}=require('./sentry-run.cjs')
const modes=['Shift','Pier','ShiftRepeat','PierRepeat']
function watch(){
 const shift=observe(),site={start:null,end:null,finished:null,sent:0,transfers:0,field:0,dry:0}
 let past=new Map()
 return ctx=>{
   const {t,mem,all,owner,seat,logs,C}=ctx
   const leg=shift(ctx)
   const target=all.find(c=>owner(c)===seat&&c.type==='constructionSite'&&c.structureType===C.STRUCTURE_TOWER)
   if(!t){
     assert(target)
     site.start=target.progress
     site.total=target.progressTotal
     site.x=target.x;site.y=target.y
     site.room=target.room
   }
   const at=o=>o.room===site.room&&o.x===site.x&&o.y===site.y
   if(target&&at(target))site.end=target.progress
   if(site.finished==null&&all.some(o=>at(o)&&o.type===C.STRUCTURE_TOWER&&owner(o)===seat)){
      site.finished=t
      site.end=site.total
   }
   if(t)for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
     if(e.event===C.EVENT_TRANSFER&&['c','rc'].includes(past.get(e.objectId))&&
        past.get(e.data.targetId)==='b'&&e.data.resourceType===C.RESOURCE_ENERGY){
       site.sent+=e.data.amount
       site.transfers++
     }
   }
   past=new Map()
   for(const c of all)if(c.type==='creep'&&owner(c)===seat&&!c.spawning){
     const role=mem[seat].creeps?.[c.name]?.role
     past.set(c._id,role)
     if(role==='b'&&site.finished==null&&c.room===site.room&&Math.max(Math.abs(c.x-site.x),Math.abs(c.y-site.y))<=3){
       site.field++
       if(!c.store?.energy)site.dry++
     }
   }
   site.request=mem[seat].pier
   return {...leg,site}
 }
}
function file(mode){
 assert(modes.includes(mode))
 return path.join(__dirname,'scratch/charter/seat4','14000-Pier-'+mode+'.json')
}
const task=m=>({key:'Pier-'+m,script:'pier-run.cjs',args:[m],done:file(m)})
if(require.main===module){
 const [op,port]=process.argv.slice(2)
 const queue=require('./fork-queue.cjs').queue
 const job=op==='race'?queue(modes.map(task),4):
  op==='first'?queue(modes.slice(0,2).map(task),2,0):
  op==='second'?queue(modes.slice(2).map(task),2,2):
  run(4,'Medic',+port,{dest:file(op),mode:op,watch:watch()})
 job.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}
module.exports={modes,file,watch}

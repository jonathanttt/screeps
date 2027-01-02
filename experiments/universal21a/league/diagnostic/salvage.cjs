'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const arms=['Base','Repeat','Recover','Again'],slot=8000,horizon=1500
function patch(old,arm){
 assert(arms.includes(arm))
 if(arms.indexOf(arm)<2)return old
 const m={...old,salvage:fs.readFileSync(require.resolve('./salvage-policy.js'),'utf8').replaceAll('\r\n','\n')}
 const a="  const reserved=require('dx').mason(c,target,sp,state)"
 for(const k of ['infra','he_infra']){
   assert.equal(m[k].split(a).length,2)
   m[k]=m[k].replace(a,a+"\n  if(require('salvage').run(c,target,sp,state,reserved,walk))return")
   new Function('module','require',m[k])
 }
 return m
}
function file(i,a){
 assert([3,4].includes(i)&&arms.includes(a))
 return path.join(__dirname,'scratch/charter','seat'+i,slot+'-Salvage-'+a+'.json')
}
function tasks(){
 return arms.flatMap(a=>[4,3].map(i=>({key:'Salvage-'+i+'-'+a,script:'salvage.cjs',args:[i,a],done:file(i,a)})))
}
async function run(index,arm,port,loan){
 const dest=loan?.dest||file(index,arm)
 if(fs.existsSync(dest))return
 const {resume}=require('./convert-world.cjs'),{hash}=require('../four/map.cjs')
 const result=await resume({tag:'seat'+index,slot,horizon,port,variant:'Charter'},async ctx=>{
   const {record,db,user,meta,startMatch,read,rooms,players,owner,C,world}=ctx
   const {seed,seat,digest,engine}=meta,home=players[seat].room
   const modules=loan?loan.patch(record.modules):patch(record.modules,arm)
   if(modules!==record.modules)await db['users.code'].update({user},{$set:{modules}})
   const measure=require('./fork-run.cjs').meter(rooms,players,owner,C)
   const ledger=require('../../g/ledger.cjs').create(rooms,players,owner,C)
   const out={index,arm,seed,seat,digest,engine,slot,horizon,code:hash(modules),players:players.map(p=>p.version),
    frames:[],builder:0,loaded:0,dispatch:0,attempt:0,received:0,qty:0,decay:0,first:null,extensions:[]}
   await startMatch()
   let prior=new Map()
   for(let t=0;t<=horizon;t++){
     const {all,logs,mem}=await read(t)
     if(loan)out.loan=mem[seat].loan?.ticks||0
     const sample=measure(t,all,logs,mem,seat)
     ledger.step(t+1,all,t?logs:[],mem)
     let ext=0
     const next=new Map(),transfers=new Set()
     if(t)for(const e of JSON.parse(logs[home]||'[]'))if(e.event===C.EVENT_TRANSFER)transfers.add(e.data.targetId)
     for(const o of all){
       if(o.room!==rooms[home])continue
       if(t&&o.type==='energy'&&o.energy>0&&world.coords[home].some(([x,y])=>Math.max(Math.abs(x-o.x),Math.abs(y-o.y))<=2))
         out.decay+=Math.ceil(o.energy/C.ENERGY_DECAY)
       if(owner(o)!==seat)continue
       if(o.type==='extension')ext++
       if(o.type!=='creep'||o.spawning)continue
       const m=mem[seat].creeps[o.name]
       if(m?.role!=='b')continue
       const energy=o.store?.energy||0
       next.set(o._id,energy)
       if(!t)continue
       out.builder++
       if(energy)out.loaded++
       if(!m.salvageTrip)continue
       out.dispatch++
       out.first??=t
       if(m.salvageTrip.at!==slot+t)continue
       out.attempt++
       // Count only an actual increase, excluding competing transfer intents.
       if(prior.get(o._id)===0&&energy>0&&!transfers.has(o._id)){
         out.received++;out.qty+=energy
       }
     }
     prior=next
     if(!t||ext!==out.extensions.at(-1).ext)out.extensions.push({t,ext})
     if(t%250===0){
       const entries=ledger.snapshot(),values=require('./sentry-run.cjs').assets(all,owner,C,slot+t,entries)
       out.frames.push({t,stats:sample.stats.map((s,i)=>({...s,assets:values[i],built:entries[i].builtValue}))})
       console.log(t,out.builder,out.dispatch,out.qty,out.decay,ext,out.loan||0)
     }
   }
   return out
 })
 fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
 fs.renameSync(dest+'.tmp',dest)
}
module.exports={file,arms,tasks,patch,slot,horizon,run}
if(require.main===module){
 const [i,a,port]=process.argv.slice(2)
 const p=i==='race'?require('./fork-queue.cjs').queue(tasks(),+a,+port):run(+i,a,+port)
 p.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}

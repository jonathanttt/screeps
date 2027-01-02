'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
function prefer(c,sp,workers){
  const room=sp.room,ctrl=room.controller
  if(!ctrl||ctrl.level<3||c.room.name!==room.name||!c.store.energy)return false
  const before=Memory.v13eStatus
  if(!before?.ok||before.wartime?.pause||before.wartime?.restart||before.risk?.power>0)return false
  if(Memory.v21i?.j?.floor||Memory.v21i?.j?.due)return false
  const distance=c.pos.getRangeTo(ctrl)
  if(distance>12||distance+6>c.pos.getRangeTo(sp))return false
  const hungry=workers.some(w=>!w.spawning&&(w.memory.role==='u'||w.memory.role==='w')&&
    w.pos.inRangeTo(ctrl,3)&&w.store.energy<8*w.getActiveBodyparts(WORK)&&w.store.getFreeCapacity(RESOURCE_ENERGY)>0)
  if(hungry){
    const a=Memory.endLeg||={first:Game.time,c:0,rc:0}
    if(c.memory.role==='rc')a.rc++
    else a.c++
  }
  return hungry
}
// The initial candidate incorrectly checked ok before the loop completed.
// Keep its exact code as a placebo; use the live tick and defense instead.
function patch(base,live=false){
  assert(!base.endLeg)
  const m={...base,endLeg:'module.exports='+prefer.toString()}
  if(live){
    assert(m.endLeg.includes('!before?.ok'))
    m.endLeg=m.endLeg.replace('!before?.ok','before?.tick!==Game.time||!before.wartime||before.wartime.blockRemote||before.paused')
  }
  for(const prefix of ['','he_']){
    function edit(key,from,to){
      const k=prefix+key
      assert.equal(m[k].split(from).length,2)
      m[k]=m[k].replace(from,()=>to)
      new Function('module','require',m[k])
    }
    const condition='need > 0 && cargo && !firstUpgrade && tr !== protectedTruck'
    edit('u18adaptive',condition,condition+" && !require('endLeg')(tr,sp,workers)")
    const pool="require('leanBank').allowUnload(sp)"
    edit('u18remote',pool,"("+pool+"&&!require('endLeg')(c,sp,locals))")
  }
  return m
}
// Returns to the spawn area after approaching the controller with cargo.
// Count one per trip, cancelling if any cargo was discharged en route.
function watch(){
 const totals={turned:0,turnedEnergy:0,dry:0,work:0,near:0,decayEstimate:0,groundStart:0,groundEnd:0,received:0}
 let prior=new Map()
 return function({t,all,mem,owner,seat,logs,C}){
   const sp=all.find(c=>c.type==='spawn'&&owner(c)===seat)
   assert(sp)
   const ctrl=all.find(c=>c.type==='controller'&&c.room===sp.room)
   const next=new Map()
   let ground=0
   for(const c of all){
     if(c.room!==sp.room)continue
     if(c.type==='energy'&&c.energy){
       ground+=c.energy
       if(t)totals.decayEstimate+=Math.ceil(c.energy/C.ENERGY_DECAY)
     }
     if(c.type!=='creep'||owner(c)!==seat||c.spawning)continue
     const role=mem[seat].creeps?.[c.name]?.role
     const dist=p=>Math.max(Math.abs(c.x-p.x),Math.abs(c.y-p.y))
     const amount=c.store?.energy||0,old=prior.get(c._id)
     const work=c.body.filter(p=>p.type===C.WORK).length
     const student=['u','w'].includes(role)&&dist(ctrl)<=3
     if(t===0&&student)assert(work>0)
     const truck=['rc','c'].includes(role)
     let seen=truck&&amount>0&&old?.seen&&amount>=old.amount
     if(truck&&amount&&dist(ctrl)<=12&&dist(sp)>=dist(ctrl)+6){
       if(t)totals.near++
       seen=true
     }
     if(seen&&dist(sp)<=3&&dist(ctrl)>12){totals.turned++;totals.turnedEnergy+=amount;seen=false}
     next.set(c._id,{seen,amount,student,truck,work})
   }
   // Snapshot bodies contain types only. Count installed WORK at action start.
   if(t)for(const c of prior.values())if(c.student){
     totals.work+=c.work
     if(!c.amount)totals.dry+=c.work
   }
   if(t)for(const log of logs)for(const e of JSON.parse(log||'[]')){
     if(e.event===C.EVENT_TRANSFER&&e.data.resourceType===C.RESOURCE_ENERGY&&prior.get(e.objectId)?.truck&&prior.get(e.data.targetId)?.student)
       totals.received+=e.data.amount
   }
   if(!t)totals.groundStart=ground
   totals.groundEnd=ground
   if(mem[seat].endLeg)totals.requests=mem[seat].endLeg
   prior=next
   return totals
 }
}
const arms=['Hunt','Finish','Last','LastRepeat']
function file(i,m){
 assert([4,3].includes(i)&&arms.includes(m))
 return path.join(__dirname,'scratch/charter/seat'+i,'14000-Leg2-'+m+'.json')
}
function task(i,m){
 return {key:'Leg2-'+i+'-'+m,script:'end-leg.cjs',args:[i,m],done:file(i,m)}
}
module.exports={prefer,patch,watch,file,task}
if(require.main===module){
 const [op,m,port]=process.argv.slice(2)
 const p=op==='live'?require('./fork-queue.cjs').queue(arms.slice(2).map(a=>task(4,a)),2,2):
  op==='race'?require('./fork-queue.cjs').queue(arms.slice(0,2).map(a=>task(4,a)),2,0):
  require('./sentry-run.cjs').run(+op,'Medic',+port,{dest:file(+op,m),mode:m,watch:watch()})
 p.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}

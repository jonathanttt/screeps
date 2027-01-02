'use strict'
// A 1,500 tick continuation is a screen only. It cannot be scored as a
// fresh 20,000 tick game. The three opponents and all player memories live on.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {hash}=require('../four/map.cjs')
const {arms,patch}=require('./sentry.cjs')
const {resume}=require('./convert-world.cjs'),{meter}=require('./fork-run.cjs')
const horizon=1500,slot=14000
function file(index,arm){
  assert([3,4].includes(index)&&arms.includes(arm))
  return path.join(__dirname,'scratch','charter','seat'+index,slot+'-Sentry-'+arm+'.json')
}
function tasks(){
  return arms.flatMap(arm=>[3,4].map(index=>({key:'Sentry-'+index+'-'+arm,
    script:'sentry-run.cjs',args:[index,arm],done:file(index,arm)})))
}
// The fresh-start ledger treats all pre-existing bodies as newborns.
// Value live units by their real expiry. Prior completed buildings stay
// outside both endpoints, since no credit is due for building them twice.
function assets(all,owner,C,now,ledger){
 const value=ledger.map(()=>0)
 for(const c of all){
   if(c.type!=='creep'||c.spawning)continue
   const i=owner(c)
   if(i<0)continue
   const cost=c.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0)
   const life=c.body.some(p=>p.type===C.CLAIM)?C.CREEP_CLAIM_LIFE_TIME:C.CREEP_LIFE_TIME
   const hp=Math.min(1,Math.max(0,c.hits/(100*c.body.length)))
   const ttl=c.ageTime==null?life:Math.min(life,Math.max(0,c.ageTime-now))
   value[i]+=cost*hp*ttl/life
 }
 return ledger.map((a,i)=>a.liquid+(Math.round(value[i])+a.spawningValue+a.builtValue)/2)
}
async function run(index,arm,port,option){
 const dest=option?.dest||file(index,arm)
 if(fs.existsSync(dest))return
 const result=await resume({tag:'seat'+index,slot,horizon,port,variant:'Charter'},async ctx=>{
   const {record,db,user,meta,startMatch,read,rooms,players,owner,C}=ctx
   const {seed,seat,digest,engine}=meta
   const base=patch(record.modules,arm)
   const modules=option?require('./spawn-slot.cjs').patch(base,option.mode):base
   if(modules!==record.modules)await db['users.code'].update({user},{$set:{modules}})
   const measure=meter(rooms,players,owner,C),ledger=require('../../g/ledger.cjs').create(rooms,players,owner,C)
   const out={index,arm,seed,seat,digest,engine,slot,horizon,code:hash(modules),
     players:players.map(p=>p.version),frames:[],births:[],cover:0,contact:0,first:null,heals:0,
     observed:{},damage:players.map(()=>0),mined:players.map(()=>({})),positions:{},salvos:0}
   const known=new Set(),born=new Set()
   let before=new Map(),held
   await startMatch()
   for(let t=0;t<=horizon;t++){
     const {all,logs,mem}=await read(t)
     const sample=measure(t,all,logs,mem,seat)
     if(option?.watch)out.leg=option.watch({t,all,mem,owner,seat,logs,C})
     ledger.step(t+1,all,t?logs:[],mem)
     const active=new Map(),a=mem[seat]
     if(option&&!option.control&&t){
       const orders=(a.v21i?.orders||[]).filter(o=>o.tick===slot+t)
       assert(orders.length<=1)
       if(a.marshal?.tick===slot+t){
         const d=a.marshal
         assert.equal(orders.length,d.winner==='none'?0:1)
         if(orders.length){
           assert.equal(d.cost,orders[0].cost)
           assert.equal(d.target,orders[0].target)
         }
         ;(out.decisions||=[]).push(d)
       }
       if(orders.length){
         const c=all.find(o=>o.type==='creep'&&owner(o)===seat&&o.name===orders[0].name&&o.spawning)
         assert(c,'requested military body missing at '+t)
         assert.equal(c.body.reduce((v,b)=>v+C.BODYPART_COST[b.type],0),orders[0].cost)
       }
     }
     held??=a.press?.held||0
     out.cover=(a.press?.held||0)-held
     if(out.cover&&!out.first)out.first=t
     for(const [room,q] of Object.entries(a.press?.book||{})){
       if(!q.mine)continue
       const spot=out.observed[room]||={first:t}
       if(q.firstSentry)spot.eligible=q.firstSentry-slot
       if(q.firstMedicBid)spot.intent=q.firstMedicBid-slot
       if(q.firstGuard)spot.arrived=q.firstGuard-slot
     }
     for(const c of all){
       if(c.type!=='creep')continue
       const i=owner(c)
       if(i<0)continue
       active.set(c._id,i)
       if(i!==seat||!a.creeps?.[c.name]?.press)continue
       if(!known.has(c._id)){
         known.add(c._id)
         if(t&&c.spawning){
           born.add(c._id)
           out.births.push({t,price:c.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0),
             target:a.creeps[c.name].target,medic:c.body.some(p=>p.type===C.HEAL)})
         }
       }
       if(!t||c.spawning||c.room!==a.creeps[c.name].target)continue
       out.contact++
       out.positions[c.room]=(out.positions[c.room]||0)+1
     }
     if(t)for(const [k,raw] of logs.entries())for(const {event,objectId,data} of JSON.parse(raw||'[]')){
       const i=before.get(objectId)
       if(event===C.EVENT_HARVEST&&i!=null&&k!==players[i].room){
         const m=out.mined[i]
         m[rooms[k]]=(m[rooms[k]]||0)+data.amount
       }
       if(!born.has(objectId))continue
       if(event===C.EVENT_HEAL)out.heals++
       if(event===C.EVENT_ATTACK){
         const b=before.get(data.targetId)
         if(b!=null){out.damage[b]+=data.damage;out.salvos++}
       }
     }
     before=active
     if(t%250===0){
       const value=assets(all,owner,C,slot+t,ledger.snapshot())
       out.frames.push({t,stats:sample.stats.map((v,i)=>({...v,assets:value[i]}))})
       if(t===0)out.initial=hash([out.frames[0],all.filter(o=>o.type==='creep').map(c=>
         [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()])
       console.log(t,out.births.length,out.cover,out.contact,out.heals,sample.stats[seat].net)
     }
   }
   return out
 })
 fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
 fs.renameSync(dest+'.tmp',dest)
}
module.exports={assets,run,file,tasks,slot,horizon}
if(require.main===module){
 const [i,arm,port]=process.argv.slice(2)
 const p=i==='race'?require('./fork-queue.cjs').queue(tasks(),4):run(+i,arm,+port)
 p.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}

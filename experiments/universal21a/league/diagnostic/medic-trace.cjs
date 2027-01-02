'use strict'
// Re-evaluate the exact Medic program on the same save. Intent, accepted
// request and observed spawn are separate observations, even on one tick.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {patch}=require('./sentry.cjs'),{slot,file}=require('./sentry-run.cjs')
const {resume}=require('./convert-world.cjs'),{meter}=require('./fork-run.cjs')
const {hash}=require('../four/map.cjs')
async function run(port,mode='Original'){
 const prior=require(file(4,'Medic'))
 const result=await resume({tag:'seat4',slot,horizon:300,port,variant:'Charter'},async ctx=>{
   const {record,user,db,meta,rooms,players,owner,C,startMatch,read}=ctx
   const {seat,digest}=meta,base=patch(record.modules,'Medic'),m=require('./spawn-slot.cjs').patch(base,mode)
   assert.equal(digest,prior.digest)
   const code=hash(m)
   assert.equal(hash(base),prior.code)
   await db['users.code'].update({user},{$set:{modules:m}})
   const measure=meter(rooms,players,owner,C)
   const events=[],frames=[],born=new Set()
   await startMatch()
   for(let t=0;t<=300;t++){
     const {all,logs,mem}=await read(t)
     const f=measure(t,all,logs,mem,seat)
     if(t===300)frames.push(f)
     const a=mem[seat],now=slot+t,created=[]
     for(const o of all)if(o.type==='creep'&&owner(o)===seat&&!born.has(o._id)){
       born.add(o._id)
       if(t&&o.spawning)created.push({role:a.creeps[o.name]?.role||null,raid:!!a.creeps[o.name]?.press,
         cost:o.body.reduce((v,b)=>v+C.BODYPART_COST[b.type],0),medic:o.body.some(b=>b.type===C.HEAL)})
     }
     if(!t)continue
     const bids=Object.entries(a.press?.book||{}).filter(([,b])=>b.firstMedicBid===now).map(([name])=>name)
     const accepted=(a.v21i?.orders||[]).filter(o=>o.tick===now).map(o=>({role:o.role,cost:o.cost,tag:o.tag,target:o.target}))
     if(bids.length||accepted.length||created.length)events.push({t,bids,accepted,created})
   }
   return {frames,code,digest,events,priorBid:prior.observed.W3N4?.intent}
 })
 delete result.frames
 if(mode!=='Original'){
   result.mode=mode
   assert(result.events.every(e=>e.accepted.length<=1))
   for(const e of result.events)if(e.accepted.length)assert.equal(e.accepted[0].cost,e.created[0]?.cost)
 }
 fs.writeFileSync(path.join(__dirname,mode==='Original'?'medic-trace.json':'medic-'+mode+'.json'),JSON.stringify(result,null,2)+'\n')
 console.log(result.events.filter(e=>e.bids.length||e.accepted.some(o=>o.cost===500)).map(e=>JSON.stringify(e)))
}
if(require.main===module)run(+process.argv[2],process.argv[3]).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})

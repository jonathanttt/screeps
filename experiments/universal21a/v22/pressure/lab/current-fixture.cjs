'use strict'
// Sanitize two public room snapshots. No player code, account identifiers,
// opaque ids, local Memory, inbox or private server credentials.
const assert=require('node:assert/strict'),fs=require('node:fs')
const home='E53N17',north='E53N18'
function capture(tick,rooms){
 const a=rooms[0].objects,owner=a.find(c=>c.type==='controller').user
 const spawn=a.find(c=>c.type==='spawn'&&c.user===owner)
 assert(spawn&&!spawn.spawning,'wait for an idle spawn')
 const rows=[]
 for(const {objects,users} of rooms)for(const o of objects){
   const {type,x,y,room}=o
   assert([home,north].includes(room))
   const q={room,type,x,y},energy=o.store?.energy||0
   if(type==='creep'){
     if(o.user!==owner){
       if(users[o.user]?.username==='Invader'&&room===home)rows.push({...q,type:'intruder',ttl:o.ageTime-tick,body:o.body.map(b=>b.type)})
       continue
     }
     const m=/^v13e-([a-z]+\d*)(?:-(\d+))?-\d+$/.exec(o.name)
     assert(m&&!o.spawning&&o.hits===o.hitsMax)
     rows.push({...q,role:m[1],...(m[2]!=null?{slot:+m[2]}:{}),body:o.body.map(p=>p.type),ttl:o.ageTime-tick,energy,fatigue:o.fatigue||0})
   }else if(type==='controller'&&room===north){
     assert(o.reservation?.user===owner)
     rows.push({...q,reserved:o.reservation.endTime-tick})
   }else if(type==='controller')rows.push({...q,level:o.level,progress:o.progress,safe:o.safeMode-tick,cooldown:o.safeModeCooldown-tick,
     charges:o.safeModeAvailable,downgrade:o.downgradeTime-tick})
   else if(type==='source')rows.push({...q,energy:o.energy,capacity:o.energyCapacity,regen:o.nextRegenerationTime-tick})
   else if(type==='energy')rows.push({...q,energy:o.energy})
   else if(type==='road')rows.push({...q,hits:o.hits,hitsMax:o.hitsMax,decay:o.nextDecayTime-tick})
   else if(type==='constructedWall')rows.push({...q,hits:o.hits})
   else if(['storage','spawn','tower','extension'].includes(type)&&o.user===owner)rows.push({...q,energy})
 }
 assert(rows.some(c=>c.role==='rm')&&rows.some(c=>c.role==='rv'))
 return {tick,rows}
}
if(require.main===module){
 const read=async url=>{const r=await fetch('https://screeps.com/api/game/'+url+'shard=shard3');assert(r.ok);return r.json()}
 ;(async()=>{
   for(let i=0;i<6;i++){
     const {time}=await read('time?')
     const rooms=await Promise.all([home,north].map(room=>read('room-objects?room='+room+'&')))
     if((await read('time?')).time!==time)continue
     const data=capture(time,rooms)
     fs.writeFileSync('current-'+time+'.json',JSON.stringify(data,null,2)+'\n',{flag:'wx'})
     console.log(time,data.rows.length,data.rows.filter(o=>o.type==='controller'||o.type==='storage'))
     return
   }
   throw Error('no common public tick')
 })().catch(e=>{console.error(e.message);process.exitCode=1})
}
module.exports={capture}

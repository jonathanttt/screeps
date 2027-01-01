'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('./fork-collect.cjs'),{hash:program}=require('../four/map.cjs')
const {resume}=require('./watch-world.cjs'),{meter}=require('./fork-run.cjs')
const {plan,file,patch}=require('./watch-plan.cjs')
function code(arm,home,m){
  if(arm==='Anchor')return m
  if(arm==='Watch')return patch(m)
  assert.equal(arm,'Harbor')
  const {from,m:parent}=require('./anchor.cjs').roster().Harbor
  return Object.fromEntries(Object.entries(parent).map(([k,s])=>[k,s.replaceAll(from,home)]))
}
async function run(job,port){
  const {arm,seat,home,horizon}=job
  return resume({...job,port},async({startMatch,read,C,record,db,user,meta,rooms,players,owner})=>{
    assert.equal(rooms[players[seat].room],home)
    assert.equal(program(record.modules),meta.hashes[seat])
    const modules=code(arm,home,record.modules)
    await db['users.code'].update({user},{$set:{modules}})
    const measure=meter(rooms,players,owner,C)
    const monitor=require('./control-meter.cjs').create(rooms,players,owner,C,seat)
    const result={...job,code:program(modules),frames:[],orders:[],patrol:[]}
    const born=new Set()
    let last=null
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t),m=mem[seat]
      const f=measure(t,all,logs,mem,seat)
      const locations=monitor(t,all,logs,mem)
      if(!t)result.first=hash(JSON.stringify([f.stats,all.filter(c=>c.type==='creep').map(c=>
        [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()]))
      for(const c of all){
        if(c.type!=='creep'||owner(c)!==seat||!c.spawning||born.has(c._id))continue
        born.add(c._id)
        const a=m.creeps?.[c.name]
        if(t&&a?.role==='intercept'){
          result.orders.push({t,room:a.target,cost:c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)})
        }
      }
      const w=m.watchGuard
      if(t&&m.muster?.relieved)result.withdrawal??=t
      if(w?.alarms)result.firstAlarm??=t
      const dest=m.flank?.active??null
      if(dest!==last){
        result.patrol.push({t,dest})
        last=dest
      }
      if(t%50)continue
      const byRoom={}
      for(const [name,r] of Object.entries(locations)){
        if(r.mine||r.credited||r.shot||r.rivals)byRoom[name]={mine:r.mine,credited:r.credited,shot:r.shot,rivals:r.rivals}
      }
      const {alarms=0,changes=0,covered=0,redirect=0,release=0}=w||{}
      result.frames.push({t,stats:f.stats,byRoom,alarms,changes,covered,redirect,release,relieved:m.muster?.relieved||0})
      if(t%250===0)console.log(job.key,t,redirect,release,f.stats[seat].net)
    }
    return result
  })
}
if(require.main===module){
  const key=process.argv[2],job=plan().find(j=>j.key===key)
  assert(job)
  assert.deepEqual(job,require('./watch-lock.json').find(j=>j.key===key))
  run(job,+process.argv[3]).then(result=>{
    const dest=file(key),tmp=dest+'.'+process.pid+'.tmp'
    fs.writeFileSync(tmp,JSON.stringify(result),{flag:'wx'})
    fs.linkSync(tmp,dest)
    fs.unlinkSync(tmp)
    process.exit(0)
  }).catch(e=>{console.error(e);process.exit(1)})
}
module.exports={run,code}

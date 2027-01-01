'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('./fork-collect.cjs')
const {plan,output,patch}=require('./muster-plan.cjs')
const {resume}=require('./same-world.cjs'),{meter}=require('./fork-run.cjs')
async function run(key,port){
  const job=plan().find(j=>j.key===key)
  assert(job)
  assert.deepEqual(job,require('./muster-lock.json').find(j=>j.key===key))
  const dest=output(key)
  assert(!fs.existsSync(dest))
  const {seat,horizon,initial,arm}=job,enabled=['Muster','Again'].includes(arm)
  const target=new Set(initial.map(o=>o.line))
  const result=await resume({...job,port},async({startMatch,read,C,record,db,env,user,keys,rooms,players,owner})=>{
    const modules=patch(record.modules)
    await db['users.code'].update({user},{$set:{modules}})
    const player=JSON.parse(await env.get(keys[seat]))
    player.muster={enabled,relieved:0,idle:0,restored:0}
    await env.set(keys[seat],JSON.stringify(player))
    const measure=meter(rooms,players,owner,C)
    const monitor=require('./control-meter.cjs').create(rooms,players,owner,C,seat)
    const result={...job,code:hash(JSON.stringify(modules)),home:rooms[players[seat].room],frames:[]}
    const miners=new Set(),working=new Set(),names=new Set()
    let productive=0,first,blocked=0,output=0
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t),m=mem[seat]
      const f=measure(t,all,logs,mem,seat)
      const data=monitor(t,all,logs,mem)
      if(!t)result.first=hash(JSON.stringify([f.stats,all.filter(c=>c.type==='creep').map(c=>
        [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()]))
      if(t)for(const raw of logs){
        if(!raw||raw==='[]')continue
        for(const e of JSON.parse(raw)){
          if(e.event!==C.EVENT_HARVEST||!working.has(e.objectId))continue
          first??=t
          output+=e.data.amount
          productive++
        }
      }
      working.clear()
      for(const o of all){
        if(o.type!=='creep'||owner(o)!==seat)continue
        const a=m.creeps?.[o.name]
        if(!a||!target.has(a.line)||a.role!=='rm')continue
        if(o.spawning&&t&&!names.has(o.name))miners.add(o.name)
        names.add(o.name)
        working.add(o._id)
      }
      if(t&&m.v13eStatus.remote?.tick===job.tick+t){
        for(const l of m.v13eStatus.remote.fleetD)
          if(target.has(l.id)&&l.miners&&l.work===0)blocked++
      }
      if(t%50)continue
      const {idle,relieved,restored}=m.muster
      const affected=[...new Set(initial.map(a=>a.room))]
      const credited=affected.reduce((n,r)=>n+(data[r]?.credited||0),0)
      result.frames.push({t,...f.stats[seat],idle,relieved,restored,first:first??null,miners:miners.size,productive,output,blocked,credited,stats:f.stats})
      if(t%250===0)console.log(job.key,t,relieved,blocked,miners.size,output,f.stats[seat].net)
    }
    return result
  })
  const tmp=dest+'.'+process.pid+'.tmp'
  fs.writeFileSync(tmp,JSON.stringify(result),{flag:'wx'})
  fs.linkSync(tmp,dest)
  fs.unlinkSync(tmp)
}
if(require.main===module)run(process.argv[2],+process.argv[3]).then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})

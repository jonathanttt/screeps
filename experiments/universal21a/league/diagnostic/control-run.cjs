'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {hash}=require('./fork-collect.cjs')
const {output,patch,init,plan}=require('./control-plan.cjs')
const {meter}=require('./fork-run.cjs'),{resume}=require('./same-world.cjs')
async function run(tag,slot,arm,horizon,port){
  const job=plan().find(r=>r.tag===tag&&r.slot===slot&&r.arm===arm)
  assert(job)
  const probe=horizon===50,dest=output(job.key)
  if(!probe){
    assert.equal(horizon,job.horizon)
    assert(!fs.existsSync(dest))
    assert.deepEqual(require('./control-lock.json').find(r=>r.key===job.key),job)
  }
  const result=await resume({...job,port,horizon},async({startMatch,read,C,record,db,env,user,keys,meta,rooms,players,owner})=>{
    const {tick,digest,seat}=meta
    assert.equal(job.digest,digest)
    const modules=patch(record.modules)
    await db['users.code'].update({user},{$set:{modules}})
    const player=JSON.parse(await env.get(keys[seat]))
    player.control=init(arm)
    await env.set(keys[seat],JSON.stringify(player))
    const measure=meter(rooms,players,owner,C)
    const mines=require('./control-meter.cjs').create(rooms,players,owner,C,seat)
    const result={...job,horizon,home:rooms[players[seat].room],code:hash(JSON.stringify(modules)),frames:[]}
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t)
      const f=measure(t,all,logs,mem,seat)
      const data=mines(t,all,logs,mem)
      if(t<=1)assert.equal(mem[seat].control.claim,player.control.claim)
      if(t===0)result.first=hash(JSON.stringify([f.stats,all.filter(o=>o.type==='creep').map(c=>
        [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()]))
      if(t%50)continue
      const {moves,bids,paid}=mem[seat].control
      const total=k=>Object.values(data).reduce((s,v)=>s+v[k],0)
      assert.equal(total('mine'),f.stats[seat].remote)
      result.frames.push({t,stats:f.stats,moves,bids,paid,rooms:structuredClone(data)})
      if(t%500===0)console.log(job.key,t,f.stats[seat].net,moves,bids,paid,total('reserve'),total('rv'))
    }
    return result
  })
  if(!probe){
    const tmp=dest+'.'+process.pid+'.tmp'
    fs.writeFileSync(tmp,JSON.stringify(result),{flag:'wx'})
    fs.linkSync(tmp,dest)
    fs.unlinkSync(tmp)
  }else console.log('probe',result.first,result.endTime)
}
if(require.main===module)run(process.argv[2],+process.argv[3],process.argv[4],+process.argv[5],+process.argv[6])
 .then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})

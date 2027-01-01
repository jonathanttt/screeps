'use strict'
// Additional challenger on exactly the same six saved worlds. No changes to
// the economic, escort allocation, or hiring rules of Anchor.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('./fork-collect.cjs'),{hash:program}=require('../four/map.cjs')
const {resume}=require('./watch-world.cjs'),{meter}=require('./fork-run.cjs')
const {file}=require('./watch-plan.cjs')
const read=k=>fs.readFileSync(require.resolve('./'+k),'utf8').replaceAll('\r\n','\n')
function patch(old){
  const m={...old,volley:read('volley-policy.js')}
  const edit=(a,b)=>{
    assert.equal(m.block.split(a).length,2)
    m.block=m.block.replace(a,()=>b)
  }
  edit(' const force=team.filter',` const fireBook={},squares=new Set()
 const counters=Memory.volley||={mass:0,switches:0,fired:0,held:0,evaded:0,steps:0}
 const volley=require('volley')
 const force=team.filter`)
  edit(`   const shot=require('lanes').focus(c,targets,force,score)
   if(shot&&c.rangedAttack(shot)===OK){`,`   const first=require('lanes').focus(c,targets,force,score)
   const shot=first&&volley.shot(c,first,targets,force,score,counters,fireBook)
   if(shot){`)
  edit('   const prey=targets[0]',`   const prey=targets[0]
   if(volley.step(c,live,force,shot||prey,counters,squares))continue`)
  new Function('module','require',m.block)
  return m
}
function plan(){
  const fingerprint=hash(['volley.cjs','volley-policy.js','watch-world.cjs','control-meter.cjs','fork-run.cjs'].map(read).join('\n'))
  return require('./watch-lock.json').filter(j=>j.arm==='Anchor').map(j=>({
    ...j,arm:'Volley',fingerprint,key:j.key.replace('Anchor','Volley')
  }))
}
async function run(job,port){
  const {seat,horizon}=job
  return resume({...job,port},async({startMatch,read,C,record,db,user,meta,rooms,players,owner})=>{
    assert.equal(job.digest,meta.digest)
    assert.equal(rooms[players[seat].room],job.home)
    assert.equal(program(record.modules),meta.hashes[seat])
    const modules=patch(record.modules)
    await db['users.code'].update({user},{$set:{modules}})
    const measure=meter(rooms,players,owner,C)
    const monitor=require('./control-meter.cjs').create(rooms,players,owner,C,seat)
    const result={...job,code:program(modules),frames:[]}
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t)
      const f=measure(t,all,logs,mem,seat)
      const data=monitor(t,all,logs,mem)
      if(!t)result.first=hash(JSON.stringify([f.stats,all.filter(c=>c.type==='creep').map(c=>
        [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()]))
      if(t%50)continue
      const byRoom=Object.fromEntries(Object.entries(data).map(([room,r])=>[room,{mine:r.mine,rivals:r.rivals}]))
      result.frames.push({t,stats:f.stats,byRoom,actions:mem[seat].volley||null})
      if(t%250===0)console.log(job.key,t,f.stats[seat].net,mem[seat].volley?.fired)
    }
    return result
  })
}
function tasks(){
  const list=plan()
  require('./pool.cjs').saveOnce('volley-lock.json',list)
  return list.map(({key})=>({key,script:'volley.cjs',args:[key],done:file(key)}))
}
if(require.main===module){
  if(process.argv.length===4){
    const key=process.argv[2],job=plan().find(j=>j.key===key)
    assert(job)
    assert.deepEqual(job,require('./volley-lock.json').find(j=>j.key===key))
    run(job,+process.argv[3]).then(result=>{
      const dest=file(key),tmp=dest+'.'+process.pid+'.tmp'
      fs.writeFileSync(tmp,JSON.stringify(result),{flag:'wx'})
      fs.linkSync(tmp,dest)
      fs.unlinkSync(tmp)
      process.exit(0)
    }).catch(e=>{console.error(e);process.exit(1)})
  }else require('./fork-queue.cjs').queue(tasks(),4).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={patch,plan,run,tasks}

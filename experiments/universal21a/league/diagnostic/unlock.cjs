'use strict'
// A single switch in the frozen Guard program. Repeat both paths from the
// same in-flight economy. No new handouts, spawn rules or mission choices.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {root}=require('./guard.cjs'),{hash}=require('../four/map.cjs')
const {resume}=require('./convert-world.cjs'),{meter}=require('./fork-run.cjs')
const {monitor}=require('./escort.cjs')
const slot=8000,horizon=1500,arms=['Wait','Feed','Feed2','Wait2']
const file=(i,a)=>path.join(root,'seat'+i,'unlock-'+a+'.json')
function apply(base,arm){
  assert(arms.includes(arm))
  if(arm.startsWith('Wait'))return base
  assert.equal(base.dx.split('"feed":false').length,2)
  const dx=base.dx.replace('"feed":false','"feed":true')
  new Function('module','require',dx)
  return {...base,dx}
}
function observe(home,seat,owner,C){
  const s={blocked:0,allowed:0,pickups:0,earlyEnergy:0,first:null,extSpend:0,unlocked:null}
  let prior=new Set(),sites=new Set(),spawn
  return (t,all,logs,mem)=>{
    const builders=new Set(),next=new Set()
    let count=0,progress=0
    for(const o of all){
      if(o.room!==home||owner(o)!==seat)continue
      if(o.type==='spawn')spawn=String(o._id)
      if(o.type==='extension')count++
      if(o.type==='constructionSite'&&o.structureType==='extension'){
        next.add(String(o._id))
        progress+=o.progress||0
      }
      if(o.type==='creep'&&mem[seat].creeps?.[o.name]?.role==='b')builders.add(String(o._id))
    }
    if(count>=4)s.unlocked??=t
    const dx=mem[seat].dx
    const b=t&&dx?.tick===slot+t&&dx.builder
    const early=b&&b.level<500&&b.original==='notFull'&&b.near
    if(early)s[b.go?'allowed':'blocked']++
    if(t)for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
      if(e.event===C.EVENT_BUILD&&sites.has(String(e.data.targetId))&&prior.has(String(e.objectId)))s.extSpend+=e.data.amount
      if(early&&b.go&&e.event===C.EVENT_TRANSFER&&String(e.objectId)===spawn&&prior.has(String(e.data.targetId))&&e.data.resourceType===C.RESOURCE_ENERGY){
        s.pickups++
        s.earlyEnergy+=e.data.amount
        s.first??=t
      }
    }
    prior=builders
    sites=next
    return {...s,count,progress}
  }
}
async function game(index,arm,port){
  assert([1,3,4,7].includes(index)&&arms.includes(arm))
  const dest=file(index,arm)
  if(fs.existsSync(dest))return
  const result=await resume({tag:'seat'+index,slot,port,horizon,variant:'Guard'},async ctx=>{
    const {meta,scripts,user,db,rooms,players,owner,C,startMatch,read}=ctx
    const {seat,digest,seed}=meta,home=rooms[players[seat].room]
    const mods=scripts.map((s,i)=>i===seat?apply(s.modules,arm):s.modules)
    await db['users.code'].update({user},{$set:{modules:mods[seat]}})
    assert.equal(hash((await db['users.code'].findOne({user})).modules),hash(mods[seat]))
    const measure=meter(rooms,players,owner,C),trace=observe(home,seat,owner,C),guards=monitor()
    const out={arm,seat,index,home,seed,slot,horizon,digest,engine:meta.engine,code:mods.map(m=>hash(m)),frames:[]}
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t)
      const f=measure(t,all,logs,mem,seat)
      const gate=trace(t,all,logs,mem)
      out.guards=guards(t,all,logs,mem,seat,owner,C)
      if(t%50===0)out.frames.push({t,stats:f.stats,gate})
      if(t%500===0)console.log(index,arm,t,gate,f.stats[seat].upgrades)
    }
    return out
  })
  fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
  fs.renameSync(dest+'.tmp',dest)
}
function tasks(index,list){
  assert([1,3,4,7].includes(index)&&list.length&&list.every(a=>arms.includes(a)))
  return list.map(a=>({key:'Unlock-'+index+'-'+a,script:'unlock.cjs',args:['game',index,a],done:file(index,a)}))
}
function compare(index){
  const {job,r}=require('./pursuit.cjs').build(index,'Guard')
  const {seat}=job
  const digest=JSON.parse(fs.readFileSync(path.join(root,'seat'+index,slot+'.meta.json'))).digest
  const rows=arms.map(a=>JSON.parse(fs.readFileSync(file(index,a))))
  return rows.map((d,k)=>{
    assert.equal(d.arm,arms[k])
    assert.equal(d.digest,digest)
    assert.equal(d.engine,'4.4.3')
    assert.equal(d.seat,seat)
    assert.equal(d.index,index)
    assert.equal(d.seed,job.seed)
    assert.equal(d.endTime,slot+horizon+1)
    assert.deepEqual(d.frames[0],rows[0].frames[0])
    assert.deepEqual(d.frames.map(f=>f.t),Array.from({length:horizon/50+1},(_,i)=>i*50))
    assert.deepEqual(d.code,r.modules.map((m,i)=>hash(i===seat?apply(m,d.arm):m)))
    const {stats,gate}=d.frames.at(-1)
    const heal=d.guards.filter(g=>g.heal>0)
    if(d.arm.startsWith('Wait'))assert.equal(gate.earlyEnergy,0)
    return {arm:d.arm,digest,code:d.code,gate,heal:heal.length,firstMedic:heal[0]?.t??null,
      ...stats[seat],bestUpgrade:Math.max(...stats.filter((s,i)=>i!==seat).map(s=>s.upgrades))}
  })
}
if(require.main===module){
  const [cmd,n,...args]=process.argv.slice(2)
  if(cmd==='game')game(+n,args[0],+args[1]).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
  else if(cmd==='queue')require('./fork-queue.cjs').queue(tasks(+n,args.slice(1)),1,+args[0]).catch(e=>{console.error(e);process.exitCode=1})
  else if(cmd==='report')console.log(JSON.stringify(compare(+n)))
}
module.exports={apply,observe,tasks,compare}

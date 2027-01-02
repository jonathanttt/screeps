'use strict'
// Compare the first 1,500 ticks past the starting safe mode, with identical
// enemy code in both arms. No changes to the game clock, terrain or shields.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {root}=require('./guard.cjs'),{hash}=require('../four/map.cjs')
const {resume}=require('./convert-world.cjs'),{meter}=require('./fork-run.cjs')
const {lineup}=require('./after-build.cjs')
const slot=20000,horizon=1500,arms=['Hold','Breach','Breach2','Hold2']
const file=(index,arm)=>path.join(root,'seat'+index,'after-'+arm+'.json')
function audit(players,rooms,owner,C){
  const homes=players.map(p=>rooms[p.room])
  const seen=new Set(),sides=homes.map(home=>({home,orders:[],entries:0,hits:0,damage:0,received:0,
    intruders:0,first:null,shield:0,spawns:0,towers:0,seen:[],open:[],fatalContacts:0}))
  let previous=new Map()
  return (t,all,logs,mem)=>{
    const current=new Map()
    for(const [i,s] of sides.entries())for(const [name,intel] of Object.entries(mem[i]?.homeRaid?.book||{})){
      if(!t||intel.seen!==slot+t||!homes.includes(name))continue
      if(!s.seen.includes(name))s.seen.push(name)
      if(!intel.protected&&!s.open.includes(name))s.open.push(name)
    }
    for(const o of all){
      const i=owner(o)
      if(i<0)continue
      const id=String(o._id)
      const s=sides[i]
      if(t&&o.type==='controller'&&o.safeMode>slot+t)s.shield++
      if(o.type==='spawn'&&t===horizon)s.spawns++
      if(o.type==='tower'&&t===horizon&&o.room===s.home)s.towers++
      const raid=o.type==='creep'&&!!mem[i]?.creeps?.[o.name]?.homeRaid
      current.set(id,{i,raid,room:o.room})
      if(!raid)continue
      const target=homes.indexOf(o.room)
      if(o.spawning&&!seen.has(id)&&t){
        s.orders.push({t,target:mem[i].creeps[o.name].target,
          cost:o.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)})
      }
      seen.add(id)
      if(target>=0&&target!==i&&!o.spawning){
        if(previous.get(id)?.room!==o.room)s.entries++
        sides[target].intruders++
        sides[target].first??=t
      }
    }
    if(t)for(const [room,raw] of logs.entries()){
      const victim=homes.indexOf(rooms[room])
      if(victim<0)continue
      const events=JSON.parse(raw||'[]'),struck=new Set()
      for(const e of events){
        if(e.event!==C.EVENT_ATTACK)continue
        const attacker=previous.get(String(e.objectId)),target=previous.get(String(e.data.targetId))
        if(!attacker?.raid||target?.i!==victim||victim===attacker.i)continue
        sides[attacker.i].hits++
        sides[attacker.i].damage+=e.data.damage||0
        sides[victim].received+=e.data.damage||0
        struck.add(String(e.data.targetId))
      }
      // Do not assign credit for a kill when several units fired together.
      for(const e of events){
        if(e.event===C.EVENT_OBJECT_DESTROYED&&e.data.type==='creep'&&struck.delete(String(e.objectId)))
          sides[victim].fatalContacts++
      }
    }
    previous=current
    return sides
  }
}
async function run(index,arm,port){
  assert([1,3,4,7].includes(index)&&arms.includes(arm))
  const dest=file(index,arm)
  if(fs.existsSync(dest))return
  const result=await resume({tag:'seat'+index,slot,port,horizon,variant:'Guard'},async ctx=>{
    const {meta,scripts,ids,db,rooms,players,owner,C,startMatch,read}=ctx
    const {seat,digest,seed}=meta
    const mods=lineup(scripts.map(s=>s.modules),seat,arm)
    const initial=[]
    const shields=(await db['rooms.objects'].find({type:'controller'})).filter(c=>owner(c)>=0)
    assert.equal(shields.length,4)
    assert(shields.every(c=>!c.safeMode||c.safeMode<=slot+1))
    for(const [i,user] of ids.entries()){
      initial.push((await db.users.findOne({_id:user})).gcl)
      await db['users.code'].update({user},{$set:{modules:mods[i]}})
      assert.equal(hash((await db['users.code'].findOne({user})).modules),hash(mods[i]))
    }
    const measure=meter(rooms,players,owner,C),trace=audit(players,rooms,owner,C)
    const out={arm,seat,index,seed,slot,horizon,digest,engine:meta.engine,code:mods.map(m=>hash(m)),
      versions:players.map(p=>p.version),initial,frames:[]}
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t)
      const f=measure(t,all,logs,mem,seat)
      out.sides=trace(t,all,logs,mem)
      if(t%50===0)out.frames.push({t,stats:f.stats})
      if(t%500===0)console.log(index,arm,t,out.sides.map(s=>s.orders.length),f.stats[seat].upgrades)
    }
    for(const [i,user] of ids.entries())
      assert.equal((await db.users.findOne({_id:user})).gcl-initial[i],out.frames.at(-1).stats[i].upgrades)
    return out
  })
  fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
  fs.renameSync(dest+'.tmp',dest)
}
function tasks(index,list){
  assert([1,3,4,7].includes(index)&&list.length&&list.every(a=>arms.includes(a)))
  const job=require('./pursuit-Guard-lock.json').find(j=>j.index===index)
  require('./guard-report.cjs').assess(job)
  const base=path.join(root,'seat'+index,'20000')
  const meta=JSON.parse(fs.readFileSync(base+'.meta.json'))
  assert.equal(meta.digest,require('./fork-collect.cjs').hash(fs.readFileSync(base+'.json')))
  assert.equal(meta.tick,slot)
  assert.equal(meta.index,index)
  return list.map(a=>({key:'After-'+index+'-'+a,script:'after.cjs',args:['game',index,a],done:file(index,a)}))
}
function compare(index){
  const rows=arms.map(a=>JSON.parse(fs.readFileSync(file(index,a))))
  const {job,r}=require('./pursuit.cjs').build(index,'Guard')
  const {seat}=job
  const digest=JSON.parse(fs.readFileSync(path.join(root,'seat'+index,'20000.meta.json'))).digest
  return rows.map((d,k)=>{
    assert.equal(d.arm,arms[k])
    assert.equal(d.digest,digest)
    assert.equal(d.engine,'4.4.3')
    assert.equal(d.seat,seat)
    assert.equal(d.index,index)
    assert.equal(d.seed,job.seed)
    assert.equal(d.endTime,slot+horizon+1)
    assert.deepEqual(d.initial,rows[0].initial)
    assert.deepEqual(d.frames.map(f=>f.t),Array.from({length:horizon/50+1},(_,i)=>i*50))
    assert.deepEqual(d.code,lineup(r.modules,seat,d.arm).map(m=>hash(m)))
    for(const i of job.roles.slice(0,3))assert.equal(d.code[i],rows[0].code[i])
    if(d.arm.startsWith('Hold'))assert.equal(d.sides[seat].orders.length,0)
    const incoming=d.sides.reduce((s,i)=>s+i.received,0)
    assert.equal(incoming,d.sides.reduce((s,i)=>s+i.damage,0))
    return {arm:d.arm,contact:incoming>0,seat,digest,code:d.code,sides:d.sides,stats:d.frames.at(-1).stats}
  })
}
if(require.main===module){
  const [cmd,n,...args]=process.argv.slice(2)
  if(cmd==='game')run(+n,args[0],+args[1]).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
  else if(cmd==='queue')require('./fork-queue.cjs').queue(tasks(+n,args.slice(1)),1,+args[0]).catch(e=>{console.error(e);process.exitCode=1})
  else if(cmd==='report')console.log(JSON.stringify(compare(+n)))
}
module.exports={audit,run,tasks,compare}

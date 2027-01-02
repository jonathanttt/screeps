'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const reach=require('./reach.cjs'),anchor=require('./anchor.cjs')
const {hash}=require('../four/map.cjs')
const dir=path.join(__dirname,'scratch','pursuit')
const file=id=>path.join(dir,'results',id+'.json.gz')
const read=name=>fs.readFileSync(path.join(__dirname,name+'-policy.js'),'utf8').replaceAll('\r\n','\n')
function patch(old,variant){
  const m={...old}
  assert(['Press','Relay','Cut','Advance'].includes(variant))
  if(variant!=='Relay'){
    m.press=read(variant==='Press'?'press':'cut')
    const op="require('block')(sp,homes,places,s,own)"
    assert.equal(m.iCampaign.split(op).length,2)
    m.iCampaign=m.iCampaign.replace(op,"require('press').run(sp,own,s,before)\n "+op)
    new Function('module','require',m.iCampaign)
  }
  if(variant==='Relay'||variant==='Advance')require('./relay.cjs').patch(m)
  return m
}
function build(index,variant){
  const {r,job}=reach.build(index,'Baseline'),seat=job.seat
  const m=r.modules[seat]=patch(r.modules[seat],['Repeat','Long'].includes(variant)?'Advance':variant)
  r.players[seat].hash=hash(m)
  r.players[seat].version=r.league.versions[3]=variant
  r.league.normalized[3]=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(job.home,'*')])))
  r.remoteHash=r.players[r.candidate].hash
  r.league.variant='Pool'+variant
  if(variant==='Long')job.ticks=20000
  const id=[r.league.variant,job.seed,job.rotation,job.ticks].join('-')
  return {r,job:{...job,id,variant,hashes:r.players.map(p=>p.hash)}}
}
function plan(variant){
  const jobs=[1,3,4,7,0,2,5,6].map(i=>build(i,variant).job)
  assert.equal(new Set(jobs.map(j=>j.normalized[3])).size,1)
  return jobs
}
function tasks(variant){
  const list=plan(variant)
  if(['Repeat','Long'].includes(variant)){
    const first=require('./pursuit-Advance-lock.json')
    for(const [k,j] of list.entries())assert.deepEqual({...j,id:first[k].id,ticks:first[k].ticks,variant:'Advance',versions:first[k].versions},first[k])
  }
  require('./pool.cjs').saveOnce('pursuit-'+variant+'-lock.json',list)
  return list.map(j=>({key:j.id,script:'pursuit.cjs',args:['run',j.index,variant],done:file(j.id)}))
}
function run(index,variant,port){
  const {r,job}=build(index,variant)
  assert.deepEqual(job,require('./pursuit-'+variant+'-lock.json').find(j=>j.index===index))
  const league=require('../engine/run.cjs').observe(r.league),track=anchor.tracker()
  const seen=new Set(),orders=[],credits=[],total={},arrivals=[],trucks=new Map(),hostiles=new Set()
  let hits=0,damage=0
  process.argv.splice(2,process.argv.length-2,job.rotation,job.ticks,port,job.seed,r.league.variant)
  require('../../v22/engine.cjs').startMatch({dir,codeCache:true,match:()=>r,observe(ctx){
    league(ctx)
    track(ctx)
    const {tick,all,owner,mem,result,C,logs,switchI}=ctx
    const seat=job.seat,a=mem[seat],state=a.v13e?.outposts
    for(const o of all){
      if(o.type!=='creep'||owner(o)!==seat)continue
      const m=a.creeps?.[o.name]
      if(!m)continue
      if(m.press)hostiles.add(String(o._id))
      if(o.spawning&&!seen.has(o._id)){
        seen.add(o._id)
        orders.push({tick,role:m.role,target:m.target||null,line:m.line||null,press:!!m.press,relay:!!m.relay,
          cost:o.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0)})
      }
      if(m.role==='rc'&&!o.spawning&&m.line){
        const last=trucks.get(o._id)
        if(o.room===m.target&&o.room!==last)arrivals.push([tick,m.target,m.line,o.store?.energy||0])
        trucks.set(o._id,o.room)
      }
    }
    for(const [id,b] of Object.entries(state?.harbor||{}))if(b.total>(total[id]||0)){
      credits.push([tick,id,b.total-(total[id]||0)])
      total[id]=b.total
    }
    if(hostiles.size)for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
      if(e.event===C.EVENT_ATTACK&&hostiles.has(String(e.objectId))){hits++;damage+=e.data.damage||0}
    }
    if(tick===1||tick%50===0){
      const p=a.press||{}
      switchI.league[seat].pursuit={spent:p.spent||0,inside:p.inside||0,hits,damage,seen:Object.keys(p.book||{}).length,
        orders:orders.filter(o=>o.relay).length,entries:arrivals.length,turns:credits.length}
    }
    if(tick===job.ticks)result.pursuit={orders,credits,arrivals,press:a.press||null,relay:a.relay||null,hits,damage}
  }})
}
if(require.main===module){
  if(process.argv[2]==='run')run(+process.argv[3],process.argv[4],+process.argv[5])
  else require('./fork-queue.cjs').queue(tasks(process.argv[2]),process.argv[2]==='Long'?3:4).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={file,plan,tasks,build,patch}

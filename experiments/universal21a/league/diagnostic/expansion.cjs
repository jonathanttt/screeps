'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const pool=require('./pool.cjs'),{hash}=require('../four/map.cjs')
const {score}=require('./fitness.cjs')
const seeds=[983531007,328658242],versions=['Hybrid','Rally','Feed','Base']
const file=(...p)=>path.join(__dirname,...p)
const dest=j=>file('results',j.id+'.json.gz')
function hybrid(feed){
  const m=require('../evolve/wedge.cjs').apply(feed,false)
  // Until four Extensions, run the unmodified Feed opening. Start measuring
  // Rally's rolling return only once the capacity threshold has been met.
  m.opening=feed.block
  m.escort=m.block
  m.block="module.exports=(sp,...args)=>(sp.room.energyCapacityAvailable<500?require('opening'):require('escort'))(sp,...args)"
  assert(m.dx.includes('"feed":true,"limit":false'))
  return m
}
function build(seed,rotation){
  // Rebind each strategy using the exact same normalized short-trial templates.
  const {m:feed,from}=pool.template('Feed')
  assert(!feed.opening&&!feed.escort)
  const m=hybrid(feed)
  const id=hash(Object.fromEntries(Object.entries(m).map(([n,s])=>[n,s.replaceAll(from,'*')])))
  const {r,job}=pool.build(seed,rotation,[...versions],{Hybrid:{m,id,from}})
  r.league.variant='Hybrid'
  job.id=['Hybrid',seed,rotation,job.ticks].join('-')
  assert.deepEqual(r.league.versions,versions)
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  for(const j of jobs){
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.equal(new Set(j.normalized).size,4)
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
// Conservative common follow-up. Keep failures in the denominator. More than
// 300 ticks is recorded as a lower bound, never as an exact recovery time.
function recovery(rows){
  const episodes=rows.flatMap(r=>r.episodes.filter(e=>e.tick>5000&&e.tick<=r.limit-300))
  const times=episodes.map(e=>e.delay==null||e.delay>300?301:e.delay).sort((a,b)=>a-b)
  const n=times.length,median=n?(times[(n-1)>>1]+times[n>>1])/2:null
  const bounded=n>0&&times[n>>1]>300
  return {n,late:times.filter(t=>t===301).length,within30:times.filter(t=>t<=30).length,
    median:bounded?null:median,bounded,pass:n>0&&!bounded&&median<=30}
}
function summarize(rows){
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const group=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(group.map(r=>r.seat).sort(),[0,1,2,3])
      const values=k=>group.map(r=>r[k])
      const mean=k=>values(k).reduce((n,v)=>n+v,0)/4
      return {version,tail:mean('tail'),floor:Math.min(...values('tail')),growth:mean('growth'),
        weakest:Math.min(...values('growth')),rcl3:values('rcl3').every(Number.isFinite)?mean('rcl3'):null,
        recovery:recovery(group)}
    })
    const [h,r]=table
    const gates={income:h.tail>r.tail,floor:h.floor>=r.floor,weakest:h.weakest>=r.weakest,recovery:h.recovery.pass}
    return {seed,table,gates,passed:Object.values(gates).every(Boolean)}
  })
  return {maps,passed:maps.every(m=>m.passed),rows}
}
const studies={expansion:{build,summarize},reinvest:require('./reinvest.cjs'),growth:require('./growth.cjs'),joint:require('./joint.cjs'),captain:require('./captain.cjs'),lease:require('./lease.cjs'),crown:require('./crown.cjs'),atlas:require('./atlas.cjs'),picket:require('./picket.cjs'),wing:require('./wing.cjs'),masters:require('./masters.cjs'),dividend:require('./dividend.cjs'),relief:require('./relief.cjs'),lifeline:require('./lifeline.cjs'),landing:require('./landing.cjs'),succession:require('./succession.cjs'),harbor:require('./harbor.cjs'),pace:require('./pace.cjs'),anchor:require('./anchor.cjs')}
function report(jobs,study='expansion'){
  const rows=jobs.flatMap(j=>{
    const d=require('../engine/score.cjs').read(dest(j))
    require('../four/publish.cjs').validate(j,d,true)
    assert.equal(d.frames.length,1+j.ticks/50)
    return j.roles.map(i=>{
      assert.equal(d.recovery[i].ticks,j.ticks)
      const s=d.recovery[i].spawn
      if(s)assert.equal(s.low.paid+s.high.paid,d.frames.at(-1).cost[i].spawn)
      const metrics=score(d,i)
      return {seed:j.seed,rotation:j.rotation,limit:j.ticks,...metrics,...(d.performance?{performance:d.performance[i]}:{}),...studies[study].costs?.(d,i,metrics),rcl3:d.players[i].milestones.rcl3??null,...d.recovery[i]}
    })
  })
  const result=studies[study].summarize(rows)
  pool.saveOnce(study+'-results.json',result)
  return result
}
function engineArgs(job,port,variant){
  const {rotation,ticks,seed}=job
  assert.equal([variant,seed,rotation,ticks].join('-'),job.id)
  return [rotation,ticks,port,seed,variant]
}
function execute(job,port,study){
  require('../../v22/pressure/trials.cjs').queued(+port)
  const {r,job:actual}=studies[study].build(job.seed,job.rotation)
  assert.deepEqual(actual,job)
  const base=require('../engine/run.cjs').observe(r.league)
  const investment=['dividend','relief','lifeline','landing','succession','harbor','pace','anchor'].includes(study)?studies.dividend.tracker():null
  const restored=new Set()
  const anchor=study==='anchor'?studies.anchor.tracker():null
  const pace=study==='pace'?studies.pace.tracker(job.roles[3]):null
  const alert=study==='harbor'?studies.harbor.tracker(job.roles[3]):null
  const renewal=study==='succession'||study==='harbor'?studies.succession.tracker():null
  const crossing=study==='landing'?studies.landing.tracker():null
  const lifeline=study==='lifeline'?studies.lifeline.tracker(job.roles[3]):null
  const captures=r.players.map((_,candidate)=>require('./observer.cjs').create({...r,candidate},true,
    ['expansion','wing','masters','dividend','relief','lifeline','landing','succession','harbor','pace','anchor'].includes(study)?null:require('./spawn.cjs').tracker()))
  process.argv.splice(2,process.argv.length-2,...engineArgs(job,port,r.league.variant))
  require('../../v22/engine.cjs').startMatch({dir:__dirname,measure:true,codeCache:true,match:()=>r,
    observe(ctx){
      base(ctx)
      if(investment)investment(ctx)
      if(lifeline)lifeline(ctx)
      if(crossing)crossing(ctx)
      if(renewal)renewal(ctx)
      if(alert)alert(ctx)
      if(pace)pace(ctx)
      if(anchor)anchor(ctx)
      if(study==='relief'){
        const i=job.roles[1],m=ctx.mem[i]
        for(const c of ctx.all)if(c.type==='creep'&&c.spawning&&ctx.owner(c)===i&&m.creeps?.[c.name]?.relief)restored.add(c._id)
        if(ctx.tick===1||ctx.tick%50===0)ctx.switchI.league[i].relief={...m.relief,starts:restored.size}
      }
      if((study==='wing'||study==='masters'||study==='dividend'||study==='relief'||study==='lifeline'||study==='landing'||study==='succession'||study==='harbor'||study==='pace'||study==='anchor')&&(ctx.tick===1||ctx.tick%50===0)){
        for(const [i,m] of ctx.mem.entries())if(m.wing){
          const {primary,delta,job,last,audit}=m.wing
          ctx.switchI.league[i].wing={primary,delta,job,last,audit}
        }
      }
      if((study==='picket'||study==='masters'||study==='dividend'||study==='relief'||study==='lifeline'||study==='landing'||study==='succession'||study==='harbor'||study==='pace'||study==='anchor')&&(ctx.tick===1||ctx.tick%50===0)){
        for(const [i,m] of ctx.mem.entries())if(m.picket){
          const {job,last,audit}=m.picket
          ctx.switchI.league[i].picket={job,last,audit}
        }
      }
      if(study==='atlas'&&(ctx.tick===1||ctx.tick%50===0)){
        for(const [i,m] of ctx.mem.entries())if(m.atlas){
          const {labels,audit}=m.atlas
          const view=Object.entries(labels).map(([room,r])=>[room,r.kind,r.hot||r.trade])
          ctx.switchI.league[i].atlas={view,paid:audit.paid||0,scout:audit.scout,purchase:audit.purchase}
        }
      }
      if(study==='growth'&&(ctx.tick===1||ctx.tick%50===0)){
        for(const [i,m] of ctx.mem.entries()){
          const st=m.v13eStatus,s=ctx.switchI.league[i]
          s.capital={energy:st.energy,capacity:st.capacity,load:m.v22?.load,net:m.v22?.net,...m.v22?.capital}
        }
      }
      const records=captures.map(capture=>{
        const result={limit:ctx.result.limit}
        capture({...ctx,result})
        return result.diagnostic
      })
      if(ctx.tick===job.ticks)ctx.result.recovery=records.map(({episodes,ticks,first,spawn},i)=>{
        const s=ctx.mem[i].reinvest
        return {episodes,ticks,first,...(spawn?{spawn}:{}),...(study==='reinvest'?{passes:s?.passes||0,waits:s?.waits||0}:{}),
          ...(study==='captain'||study==='crown'?{commandAudit:ctx.mem[i].commandAudit||{}}:{}),
          ...(study==='atlas'?{atlasAudit:ctx.mem[i].atlas?.audit||{}}:{}),
          ...(study==='wing'?{wingAudit:ctx.mem[i].wing?.audit||{}}:{}),
            ...(study==='picket'?{picketAudit:ctx.mem[i].picket?.audit||{}}:{}),
          ...(study==='lease'||study==='crown'?{leaseAudit:ctx.mem[i].leaseAudit||{}}:{})}
      })
    }})
}
function worker(port,maxGames=Infinity,study='expansion'){
  assert(Object.hasOwn(studies,study))
  const jobs=require('./'+study+'-lock.json'),active=()=>fs.existsSync(file('scratch',study+'.enabled'))
  if(!active()||fs.existsSync(file(study+'-results.json')))return
  for(const [index,j] of jobs.entries()){
    if(!active())return
    if(fs.existsSync(dest(j))||fs.existsSync(dest(j)+'.lock'))continue
    const base=file('scratch',j.id),claim=base+'.claim'
    try{fs.writeFileSync(claim,String(process.pid),{flag:'wx'})}
    catch(e){if(e.code==='EEXIST')continue;throw e}
    try{
      while(active()&&os.freemem()<1.35*1024**3)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15000)
      if(!active()||fs.existsSync(dest(j)))continue
      const resume=require('../engine/resume.cjs')
      for(let attempt=0;active();attempt++){
        const fd=fs.openSync(base+'.log','a')
        let child
        try{
          child=spawnSync(process.execPath,['--no-node-snapshot',__filename,'engine',index,port,study],
            {cwd:__dirname,windowsHide:true,stdio:['ignore',fd,fd]})
        }finally{fs.closeSync(fd)}
        if(resume.again(child.status,attempt,dest(j))){
          resume.preserve(base)
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,3000)
          continue
        }
        assert.equal(child.status,0,child.error?.message||j.id+' failed')
        assert(fs.existsSync(dest(j)))
        break
      }
    }finally{fs.unlinkSync(claim)}
    if(--maxGames===0)break
  }
  if(jobs.every(j=>fs.existsSync(dest(j))))report(jobs,study)
}
if(require.main===module){
  const [mode,index,port,study='expansion']=process.argv.slice(2)
  assert(Object.hasOwn(studies,study))
  fs.mkdirSync(file('scratch'),{recursive:true})
  if(mode==='plan')pool.saveOnce('expansion-lock.json',plan())
  else if(mode==='report')console.log(report(require('./'+study+'-lock.json'),study).maps)
  else {assert.equal(mode,'engine');execute(require('./'+study+'-lock.json')[+index],+port,study)}
}
module.exports={build,plan,recovery,summarize,worker,engineArgs}

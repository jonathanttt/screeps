'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const reach=require('./reach.cjs'),anchor=require('./anchor.cjs')
const {hash}=require('../four/map.cjs')
const dir=path.join(__dirname,'scratch','pursuit')
const file=id=>path.join(dir,'results',id+'.json.gz')
const read=name=>fs.readFileSync(path.join(__dirname,name+'-policy.js'),'utf8').replaceAll('\r\n','\n')
function patch(old,variant){
  if(['Beacon','Circuit'].includes(variant))return require('./beacon.cjs').patch(patch(old,'Dry'),variant)
  if(variant==='NetCarry')return require('./net-carry.cjs').patch(patch(old,'Tap'))
  if(variant==='Berth')return patch(old,'Dry')
  if(variant==='Tap')return require('./tap.cjs').patch(patch(old,'Dry'))
  if(variant==='Itinerary')return require('./itinerary.cjs').patch(patch(old,'Dry'))
  if(variant==='DryWindow')return require('./clock-build.cjs').build(patch(old,'Charter'),variant)
  if(variant==='Dry')return require('./yield-build.cjs').build(patch(old,'Charter'),'Dry')
  if(variant==='Charter')return require('./charter.cjs').patch(patch(old,'Tempo'))
  if(variant==='Tempo')return require('./tempo.cjs').patch(patch(old,'Guard'))
  if(variant==='Guard')return require('./guard.cjs').patch(patch(old,'Clear'))
  if(variant==='Pivot')return require('./pivot-build.cjs').apply(patch(old,'Clear'))
  if(variant==='Margin')return require('./margin-build.cjs').apply(patch(old,'Clear'))
  if(variant==='Clear')return require('./convert-build.cjs').patch(patch(old,'Advance'),'Clear')
  if(variant==='Foundry'){
    const m=patch(old,'Probe'),marker='const go=enabled&&'
    assert.equal(m.dx.split(marker).length,2)
    m.foundry=read('foundry')
    m.dx=m.dx.replace(marker,"const go=require('foundry').release(c,target,sp,state)||enabled&&")
    new Function('module','require',m.dx)
    return m
  }
  if(variant==='Probe')return require('./growth-trace.cjs').patch(patch(old,'Greed'))
  if(variant==='Shuttle')return require('./shuttle.cjs').patch(patch(old,'Advance'))
  if(variant==='Greed')return require('./greed.cjs').patch(patch(old,'Advance'))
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
  const m=r.modules[seat]=patch(r.modules[seat],['Repeat','Long','Meter'].includes(variant)?'Advance':variant)
  if(['Berth','Tap','NetCarry'].includes(variant))job.site=require('./berth.cjs').place(r,seat)
  r.players[seat].hash=hash(m)
  r.players[seat].version=r.league.versions[3]=variant
  r.league.normalized[3]=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(job.home,'*')])))
  r.remoteHash=r.players[r.candidate].hash
  r.league.variant='Pool'+variant
  if(['Long','Greed','Clear','Margin','Pivot','Guard','Tempo','Charter','Dry','DryWindow','Itinerary','Berth','Tap','NetCarry','Beacon','Circuit'].includes(variant))job.ticks=20000
  if(['Meter','Shuttle'].includes(variant))job.ticks=6000
  if(['Probe','Foundry'].includes(variant))job.ticks=16000
  const id=[r.league.variant,job.seed,job.rotation,job.ticks].join('-')
  return {r,job:{...job,id,variant,hashes:r.players.map(p=>p.hash)}}
}
function plan(variant){
  const jobs=(['Meter','Shuttle'].includes(variant)?[7]:['Probe','Foundry'].includes(variant)?[1]:[1,3,4,7,0,2,5,6]).map(i=>build(i,variant).job)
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
function run(index,variant,port,repeat){
  const root=repeat?require('./replica.cjs').folder(repeat,variant,index):dir
  const {r,job}=build(index,variant)
  assert.deepEqual(job,require('./pursuit-'+variant+'-lock.json').find(j=>j.index===index))
  const league=require('../engine/run.cjs').observe(r.league),track=anchor.tracker()
  const charter=['Charter','Dry','DryWindow','Itinerary','Berth','Tap','NetCarry','Beacon','Circuit'].includes(variant)?require('./charter.cjs').observer(job):null
  const gate=variant==='Clear'?require('./landing.cjs').tracker():null
  const edgeWatch=gate?{seat:job.seat,...require('./edge-watch.cjs').watch()}:null
  const meter=(['Meter','Shuttle','Dry','DryWindow','Itinerary','Berth','Tap','NetCarry','Beacon','Circuit'].includes(variant)||variant==='Charter'&&index!==1)?require('./home-meter.cjs').meter(job,root):null
  const seen=new Set(),orders=[],credits=[],total={},arrivals=[],trucks=new Map(),hostiles=new Set()
  let hits=0,damage=0
  const beacon=['Beacon','Circuit'].includes(variant)?require('./beacon.cjs').observer(job,r):null
  const tap=job.site?require('./tap.cjs').observer(job,r):null
  const visits={scoutTicks:0,outside:0,deep:0,arrivals:[],sight:{}}
  const delayed={ticks:0,first:null,skipped:{},spentOn:{}}
  process.argv.splice(2,process.argv.length-2,job.rotation,job.ticks,port,job.seed,r.league.variant)
  require('../../v22/engine.cjs').startMatch({dir:root,codeCache:true,match:()=>r,
    afterTick:variant==='Guard'?require('./guard.cjs').checkpoints(job,r.modules):
      variant==='Charter'&&index!==1?require('./guard.cjs').checkpoints(job,r.modules,path.join(__dirname,'scratch','charter')):undefined,
    observe(ctx){
    league(ctx)
    track(ctx)
    if(charter)charter(ctx)
    if(meter)meter(ctx)
    if(tap)tap(ctx)
    if(variant==='NetCarry'&&ctx.tick===job.ticks)ctx.result.directFlow=ctx.mem[seat].directFlow||null
    if(beacon)beacon(ctx)
    if(gate){
      gate({...ctx,edgeWatch})
      if(ctx.tick===job.ticks)ctx.result.edge=edgeWatch.report()
    }
    const {tick,all,owner,mem,result,C,logs,switchI}=ctx
    const seat=job.seat,a=mem[seat],state=a.v13e?.outposts
    for(const o of all){
      if(o.type!=='creep'||owner(o)!==seat)continue
      const m=a.creeps?.[o.name]
      if(!m)continue
      if(variant==='Itinerary'&&!o.spawning&&m.role==='scout'){
        visits.scoutTicks++
        if(o.room!==job.home)visits.outside++
        const route=m.march
        if(route?.path.length===3&&route.dest===o.room){
          visits.deep++
          if(visits.arrivals.at(-1)?.at!==route.at)visits.arrivals.push({tick,at:route.at,room:o.room})
        }
      }
      if(m.press)hostiles.add(String(o._id))
      if(o.spawning&&!seen.has(o._id)){
        seen.add(o._id)
        orders.push({tick,role:m.role,target:m.target||null,line:m.line||null,press:!!m.press,relay:!!m.relay,...(m.growth?{growth:m.growth}:{}),
          ...(charter&&m.charter?{charter:m.charter}:{}),
          ...(variant==='Guard'&&m.guard600?{guard:true,parts:o.body.map(p=>p.type)}:{}),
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
    if(['Probe','Foundry'].includes(variant)&&tick%1000===0){
      if(variant==='Foundry')result.foundry=a.foundry||null
      result.growthTrace=a.growthTrace||{}
      fs.writeFileSync(path.join(root,job.id+'.trace.json'),JSON.stringify(result.growthTrace)+'\n')
    }
    if(variant==='Pivot'&&tick===job.ticks)result.pivot=state?.pivot||null
    if(variant==='Margin'&&tick%50===0){
      const {credit,army,field,ticks,first,tight,skips,tests,redirects,switches,missing}=a.margin
      switchI.league[seat].margin={credit,army,field,ticks,first,tight,skips,tests,redirects,switches,missing:!!missing}
    }
    if(variant==='DryWindow'){
      const q=a.turnClock
      if(q?.tick===tick){
        delayed.first??=tick
        delayed.ticks++
        delayed.skipped[q.skipped]=(delayed.skipped[q.skipped]||0)+1
        const last=orders.at(-1),winner=last?.tick===tick?last.role:'wait'
        delayed.spentOn[winner]=(delayed.spentOn[winner]||0)+1
      }
      if(tick%500===0)console.log('deadline',tick,JSON.stringify(delayed))
      if(tick===job.ticks)result.delayed=delayed
    }
    if(variant==='Itinerary'){
      for(const [name,i] of Object.entries(state?.rooms||{}))if(i.seen){
        const record=visits.sight[name]||={first:tick}
        record.back=i.back
        record.paid=i.paid
      }
      if(tick%1000===0)console.log('scouting',tick,visits.scoutTicks,visits.outside,visits.arrivals.length)
      if(tick===job.ticks)result.visits=visits
    }
    if(tick===job.ticks)result.pursuit={orders,credits,arrivals,press:a.press||null,relay:a.relay||null,hits,damage}
  }})
}
// Two queues may approach the same last seat. A single process owns the
// match and writes its replay; the second waits only for that owner's result.
function runOnce(index,variant,port){
  if(variant!=='Greed')return run(index,variant,port)
  const j=require('./pursuit-Greed-lock.json').find(x=>x.index===index)
  const done=file(j.id),claim=path.join(dir,j.id+'.owner')
  if(fs.existsSync(done))return
  try{fs.writeFileSync(claim,String(process.pid),{flag:'wx'})}
  catch(e){
    if(e.code!=='EEXIST')throw e
    const check=setInterval(()=>{
      if(fs.existsSync(done))return clearInterval(check)
      if(!fs.existsSync(claim))throw Error('Greed worker exited without a replay '+j.id)
      const pid=Number(fs.readFileSync(claim,'utf8'))
      if(pid)process.kill(pid,0)
    },5000)
    return
  }
  process.on('exit',()=>fs.unlinkSync(claim))
  if(!fs.existsSync(done))run(index,variant,port)
}
if(require.main===module){
  if(process.argv[2]==='repeat')run(+process.argv[3],process.argv[4],+process.argv[6],process.argv[5])
  else if(process.argv[2]==='run')runOnce(+process.argv[3],process.argv[4],+process.argv[5])
  else require('./fork-queue.cjs').queue(tasks(process.argv[2]),process.argv[2]==='Long'?3:4).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={file,plan,tasks,build,patch}

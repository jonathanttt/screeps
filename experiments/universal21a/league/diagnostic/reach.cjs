'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const anchor=require('./anchor.cjs'),reference=require('./anchor-lock.json')
const dir=path.join(__dirname,'scratch','reach')
const file=key=>path.join(dir,'results',key+'.json.gz')
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8').replaceAll('\r\n','\n')
function patch(old,variant){
  assert(['Reach','Stride','Launch','Baseline'].includes(variant))
  if(variant==='Baseline')return old
  const m={...old,reach:read('reach-policy.js')}
  for(const name of ['u18remote','he_u18remote']){
    const edit=(a,b)=>{
      assert.equal(m[name].split(a).length,2,a)
      m[name]=m[name].replace(a,()=>b)
    }
    if(variant!=='Launch'){
      const tail='[WORK,WORK,WORK,WORK,WORK,CARRY,MOVE,MOVE]:starter'
      edit(tail,tail.slice(0,-7)+`require('reach').direct(src,cap,!info.reserved,power)?[WORK,MOVE,WORK,MOVE]:starter`)
    }
    if(variant!=='Stride'){
      edit("   require('anchor').record(ctl,c,now)",`   if(!c.memory.anchorAt)state.hitFront={at:now,room:c.memory.target}
   require('anchor').record(ctl,c,now)`)
      edit(' const credits=state.delivered-state.reinvest',` const hit=state.hitFront
 const push=require('reach')
 const stocked=P.coords[0].every((_,field)=>locals.some(c=>c.memory.role==='m'&&c.memory.field===field&&
   c.ticksToLive>120&&c.getActiveBodyparts(WORK)>0))
 for(const b of bids){
   if(!b.line||!['rm','rc'].includes(b.role))continue
   const g=groups[b.room],i=g.info
   const ctx={role:b.role,charge:b.charge,gain:b.gain,open:policy==='open',
     homeWork:j.work,cars:healthy('c'),covered:stocked,invested:state.projectCost||0,capacity:b.d?.capacity,
     adjacent:i.path.length===2,unsafe:g.risk||!g.reach||i.foreign||i.brake>now||i.until>now||!!i.threat}
   if(!ready&&push.launch(ctx)&&(!ctx.invested||state.firstLine===b.line)){
     b.launch=true;b.rank+=4000
   }
   if(hit&&b.reason==='open'&&b.role==='rm'&&push.alternate({...ctx,ready:ready&&stocked,
     lossAge:now-hit.at,since:now-(state.lastShift??-500),fresh:now-i.seen<80,tried:!!i.paid,route:b.room,hit:hit.room})){
     b.shift=true;b.debit=0;b.rank+=650
   }
 }
 const credits=state.delivered-state.reinvest`)
      edit('if(j.coverBid||!ready||recall||sp.spawning','if(j.coverBid||!ready&&!offer?.launch||recall||sp.spawning')
      edit(' const next=!scoutUnit&&!recon&&explore',' const next=!offer?.launch&&!scoutUnit&&!recon&&explore')
      edit(' const memory={role,remote:true,v13e:true,home,target:room,line}',` const memory={role,remote:true,v13e:true,home,target:room,line}
 if(next.launch)memory.earlyReach=true
 if(next.shift)memory.fallbackReach=true`)
      edit('restore:!!next.restore,lease:', 'launch:!!next.launch,shift:!!next.shift,restore:!!next.restore,lease:')
      edit(' i.paid+=a.cost',` if(a.launch&&a.role==='rm')state.firstLine=a.line
 if(a.shift)state.lastShift=a.at
 i.paid+=a.cost`)
    }
    new Function('module','require',m[name])
  }
  if(variant!=='Stride'){
    assert(m.fBudget.includes('pending={commit,price,role,critical:'))
    m.fBudget=m.fBudget.replace('pending={commit,price,role,critical:','pending={commit,price,role,early:memory.earlyReach,critical:')
      .replace('if(!safe&&!vital&&','if(!safe&&(pending.early&&role===\'u\'||!vital)&&')
    new Function('module','require',m.fBudget)
  }
  return m
}
function build(index,variant='Reach'){
  const ref=reference[index],{r,job}=anchor.build(ref.seed,ref.rotation)
  assert.deepEqual(job,ref)
  const {seed,rotation,roles,terrain}=ref,seat=roles[3],home=r.world.rooms[r.players[seat].room]
  const old=r.modules[seat],m=patch(old,variant)
  r.modules[seat]=m
  r.players[seat].hash=hash(m)
  r.players[seat].version=variant
  r.league.versions[3]=variant
  r.league.normalized[3]=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(home,'*')])))
  r.remoteHash=r.players[r.candidate].hash
  const label=r.league.variant='Pool'+variant
  const ticks=4000,id=[label,seed,rotation,ticks].join('-')
  return {r,job:{index,variant,id,seed,rotation,roles,terrain,seat,home,ticks,
    normalized:r.league.normalized,versions:r.league.versions,hashes:r.players.map(p=>p.hash)}}
}
function plan(variant){
  return [6,3,4,0,2,7,1,5].map(i=>build(i,variant).job)
}
function run(index,variant,port){
  const {r,job}=build(index,variant)
  assert.deepEqual(job,require('./reach-'+variant+'-lock.json').find(j=>j.index===index))
  const league=require('../engine/run.cjs').observe(r.league)
  const track=anchor.tracker()
  const seen=new Set(),orders=[],changes=[]
  let relieved=0
  process.argv.splice(2,process.argv.length-2,job.rotation,job.ticks,port,job.seed,r.league.variant)
  require('../../v22/engine.cjs').startMatch({dir,codeCache:true,match:()=>r,observe(ctx){
    league(ctx)
    track(ctx)
    const {tick,all,owner,mem,result,C}=ctx
    for(const o of all){
      if(o.type!=='creep'||!o.spawning||seen.has(o._id))continue
      seen.add(o._id)
      const seat=owner(o),m=mem[seat]?.creeps?.[o.name]
      if(!m)continue
      const type=m.role
      if(tick>1100&&!['rm','rc','intercept','rv'].includes(type))continue
      orders.push({tick,seat,type,room:m.target||null,cost:o.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0),
        early:!!m.earlyReach,shift:!!m.fallbackReach,fast:type==='rm'&&!o.body.some(b=>b.type===C.CARRY)})
    }
    const a=mem[job.seat]
    if(a.muster?.relieved>relieved){
      relieved=a.muster.relieved
      changes.push({tick,relieved,room:a.v13e?.outposts?.hitFront?.room||null})
    }
    if(tick===job.ticks){result.reachOrders=orders;result.reachChanges=changes}
  }})
}
function tasks(variant){
  const list=plan(variant)
  require('./pool.cjs').saveOnce('reach-'+variant+'-lock.json',list)
  return list.map(j=>({key:j.id,script:'reach.cjs',args:['run',j.index,variant],done:file(j.id)}))
}
if(require.main===module){
  if(process.argv[2]==='run')run(+process.argv[3],process.argv[4],+process.argv[5])
  else require('./fork-queue.cjs').queue(tasks(process.argv[2]||'Reach'),4).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={file,build,plan,patch,tasks}

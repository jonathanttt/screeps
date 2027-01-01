'use strict'
// Post-hoc stress case. Freeze the other three programs and their seats.
// Repeat each arm twice. No map, seed or rival names enter the policy.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const anchor=require('./anchor.cjs'),{hash}=require('../four/map.cjs')
const armNames=['Harbor','Muster','Anchor','Shell']
const dir=path.join(__dirname,'scratch','anchor-opening')
const seed=268756969,rotation=2,ticks=4000
function protect(body){
  const work=body.filter(p=>p==='work')
  const move=body.filter(p=>p==='move')
  if(work.length<2||move.length<2||body.length!==work.length+move.length+1||!body.includes('carry'))return body
  return [...work.slice(1),...move.slice(1),'carry','work','move']
}
function compile(name){
  const {Harbor,Anchor}=anchor.roster()
  if(name==='Harbor')return Harbor
  if(name==='Anchor')return Anchor
  assert(name==='Muster'||name==='Shell')
  const from=Harbor.from
  const m=name==='Muster'?require('./muster-plan.cjs').patch(Harbor.m):{...Anchor.m}
  for(const k of ['u18remote','he_u18remote']){
    const token=name==='Muster'?"require('muster')(units,WORK,Memory.muster,c=>{":"const rc=sp.spawnCreep(body,'v13e-'"
    assert.equal(m[k].split(token).length,2)
    m[k]=m[k].replace(token,()=>name==='Muster'?
      "Memory.muster||={enabled:true,relieved:0,restored:0,idle:0}\n "+token:
      "const rc=sp.spawnCreep(role==='rm'?require('protect')(body):body,'v13e-'")
    new Function('require','module',m[k])
  }
  if(name==='Shell')m.protect='module.exports='+protect.toString().replaceAll('\r\n','\n')
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,v])=>[k,v.replaceAll(from,'*')])))
  return {m,id,from}
}
function build(arm,repeat){
  const {r,job}=anchor.build(seed,rotation)
  const p=job.roles[3],home=r.world.rooms[r.players[p].room]
  assert.equal(home,'W4N4')
  const {m,from,id}=compile(arm)
  r.modules[p]=Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,home)]))
  r.players[p].hash=hash(r.modules[p])
  r.players[p].version='Test'+arm
  r.league.versions[3]='Test'+arm
  r.league.normalized[3]=id
  r.remoteHash=r.players[r.candidate].hash
  const variant=r.league.variant='PoolOpening'+arm+repeat
  const key=[variant,seed,rotation,ticks].join('-')
  return {r,job:{arm,repeat,variant,seed,rotation,ticks,key,p,home,
    terrain:job.terrain,roles:job.roles,hashes:r.players.map(p=>p.hash),normalized:r.league.normalized}}
}
function plan(){
  const entries=[1,2].flatMap(rep=>armNames.map(n=>build(n,rep).job))
  const j=require('./anchor-lock.json').find(x=>x.seed===seed&&x.rotation===rotation)
  for(const a of entries){
    assert.deepEqual(a.roles,j.roles)
    assert.deepEqual(a.normalized.slice(0,3),j.normalized.slice(0,3))
    assert.equal(a.terrain,j.terrain)
    assert.deepEqual(a.hashes.filter((_,i)=>i!==a.p),entries[0].hashes.filter((_,i)=>i!==a.p))
  }
  return entries
}
function file(key){return path.join(dir,'results',key+'.json.gz')}
function run(index,port){
  const locked=require('./anchor-opening-lock.json')[index]
  const {r,job}=build(locked.arm,locked.repeat)
  assert.deepEqual(locked,job)
  const league=require('../engine/run.cjs').observe(r.league)
  const audit=anchor.tracker(),p=job.p
  process.argv.splice(2,process.argv.length-2,rotation,ticks,port,seed,job.variant)
  const trace=[],orders=[],seen=new Set()
  const chain=require('node:crypto').createHash('sha256')
  let old=null
  require('../../v22/engine.cjs').startMatch({dir,match:()=>r,codeCache:true,observe(ctx){
    league(ctx)
    audit(ctx)
    const {tick,all,mem,owner,C,result}=ctx
    const m=mem[p],a=[]
    for(const c of all){
      if(c.type!=='creep')continue
      const i=owner(c),v=mem[i]?.creeps?.[c.name],value=c.store?.energy||0
      if(tick<=850)a.push([i,c.name,c.room,c.x,c.y,c.hits,value,!!c.spawning])
      if(i!==p||!v)continue
      if(c.spawning&&!seen.has(c._id)){
        seen.add(c._id)
        orders.push([tick,v.role,v.target||null,c.body.reduce((n,k)=>n+C.BODYPART_COST[k.type],0)])
      }
    }
    if(tick<=850){
      chain.update(JSON.stringify(a.sort()))
      if(tick===850)result.before=chain.digest('hex')
    }
    const s=m.muster||{},b=m.control||{}
    const key=[s.relieved||0,b.pause||0,b.rescues||0,b.divert||0,b.paid||0].join('/')
    if(key!==old)trace.push([tick,key,b.last?.room||null])
    old=key
    if(tick===ticks){result.armTrace=trace;result.births=orders}
  }})
}
if(require.main===module){
  if(process.argv[2]==='run')run(+process.argv[3],+process.argv[4])
  else{
    const jobs=plan()
    require('./pool.cjs').saveOnce('anchor-opening-lock.json',jobs)
    require('./fork-queue.cjs').queue(jobs.map((j,i)=>({key:j.key,script:'anchor-opening.cjs',
      args:['run',i],done:file(j.key)})),4).catch(e=>{console.error(e);process.exitCode=1})
  }
}
module.exports={armNames,plan,build,protect,file}

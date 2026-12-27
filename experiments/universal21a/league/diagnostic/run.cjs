'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {hash}=require('../four/map.cjs')
const {candidate,jobs}=require('../evolve/final.json')
const {names,apply}=require('./policy.cjs')
const file=(...parts)=>path.join(__dirname,...parts)
const ref=jobs[2]
function build(name){
  const {seed,rotation}=ref,ticks=10000
  const r=require('../evolve/final.cjs').build(seed,rotation,candidate)
  assert.deepEqual(r.league.normalized,ref.normalized)
  assert.deepEqual(r.league.roles,ref.roles)
  const i=r.candidate,home=r.world.rooms[r.players[i].room]
  const m=r.modules[i]=apply(r.modules[i],name)
  const normalized=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(home,'*')])))
  r.players[i].hash=r.remoteHash=hash(m)
  r.players[i].version=r.league.versions[0]=name
  r.league.normalized[0]=normalized
  r.league.variant='Check'+name
  const id=[r.league.variant,seed,rotation,ticks].join('-')
  const job={...ref,id,ticks,versions:r.league.versions,normalized:r.league.normalized}
  return {r,job}
}
function plan(){
  const a=names.map(n=>build(n).job)
  assert.equal(new Set(a.map(j=>j.normalized[0])).size,names.length)
  return a
}
const clean={...ref,id:['Clean',ref.seed,ref.rotation,10000].join('-'),ticks:10000}
function execute(name,port){
  if(name==='Clean'){
    const r=require('../evolve/final.cjs').build(ref.seed,ref.rotation,candidate)
    assert.deepEqual(r.league.normalized,ref.normalized)
    assert.deepEqual(r.league.roles,ref.roles)
    r.league.variant='Clean'
    process.argv.splice(2,process.argv.length-2,clean.rotation,clean.ticks,port,clean.seed,'Clean')
    return require('../../v22/engine.cjs').startMatch({dir:__dirname,codeCache:true,match:()=>r,
      observe:require('../engine/run.cjs').observe(r.league)})
  }
  if(name==='Both'&&fs.existsSync(file('scratch','verify.enabled')))play(['Clean'],port)
  const {job,r}=build(name)
  assert.deepEqual(job,require('./plan.json')[names.indexOf(name)])
  const capture=require('./observer.cjs').create(r),observe=require('../engine/run.cjs').observe(r.league)
  process.argv.splice(2,process.argv.length-2,job.rotation,job.ticks,port,job.seed,r.league.variant)
  require('../../v22/engine.cjs').startMatch({dir:__dirname,codeCache:true,match:()=>r,
    observe(ctx){observe(ctx);capture(ctx)}})
}
function play(namesToRun,port){
  fs.mkdirSync(file('scratch'),{recursive:true});fs.mkdirSync(file('results'),{recursive:true})
  for(const name of namesToRun){
    const job=name==='Clean'?clean:require('./plan.json')[names.indexOf(name)]
    assert(job)
    const base=file('scratch',job.id),target=file('results',job.id+'.json.gz')
    if(fs.existsSync(target))continue
    assert(!fs.existsSync(target+'.lock'))
    while(os.freemem()<1.35*1024**3)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15000)
    const fd=fs.openSync(base+'.log','a')
    try{
      const child=spawnSync(process.execPath,['--no-node-snapshot',__filename,'engine',name,port],
        {cwd:__dirname,windowsHide:true,stdio:['ignore',fd,fd]})
      assert.equal(child.status,0,child.error?.message||job.id+' failed')
    }finally{fs.closeSync(fd)}
  }
}
function intercept(index,port){
  const opt=file('scratch','priority.json')
  if(!fs.existsSync(opt))return
  const todo=JSON.parse(fs.readFileSync(opt))[index]
  if(!todo)return
  // Release the original match if optional instrumentation fails.
  try{play(todo,port)}catch(err){
    fs.writeFileSync(file('scratch','error-'+index+'.log'),err.stack)
    console.error('diagnostic interrupted',err.message)
  }
}
if(require.main===module){
  const [mode,name,port]=process.argv.slice(2)
  if(mode==='plan')fs.writeFileSync(file('plan.json'),JSON.stringify(plan(),null,2)+'\n',{flag:'wx'})
  else if(mode==='engine')execute(name,+port)
  else if(mode==='play'){
    os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
    play(name?[name]:names,39651)
  }else throw Error('plan, play [name], engine')
}
module.exports={play,build,plan,intercept,clean}

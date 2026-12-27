'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),crypto=require('node:crypto')
const {match,hash}=require('../four/map.cjs')
const {names}=require('./policy.cjs'),draw=require('./draw.json')
const {read}=require('../engine/score.cjs')
const {score,select,judge}=require('./fitness.cjs')
const dir=__dirname,file=(...p)=>path.join(dir,...p)
const dest=j=>file('results',j.id+'.json.gz')
const pause=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)
const samples={}
function template(name){
  if(!samples[name]){
    const {r,job}=require('./run.cjs').build(name),i=r.candidate
    assert.deepEqual(job,require('./plan.json')[names.indexOf(name)])
    samples[name]={m:r.modules[i],id:job.normalized[0],from:r.world.rooms[r.players[i].room]}
  }
  return samples[name]
}
function build(seed,rotation,chosen,extra={}){
  const cup=chosen.length===2
  assert([1,2,4].includes(chosen.length))
  const r=match(seed,rotation,cup?['E','O','B','C']:['A','E','B','C'])
  for(const [k,name] of chosen.entries()){
    const i=r.league.roles[k],p=r.players[i],home=r.world.rooms[p.room],{m,id,from}=extra[name]||template(name)
    const bind=to=>Object.fromEntries(Object.entries(m).map(([key,s])=>[key,s.replaceAll(from,to)]))
    assert.equal(hash(bind('*')),id)
    const mods=r.modules[i]=bind(home)
    for(const s of Object.values(mods))for(const room of s.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(room,home)
    p.version=r.league.versions[k]=name
    p.hash=hash(mods)
    r.league.normalized[k]=id
  }
  r.remoteHash=r.players[r.candidate].hash
  const ticks=chosen.length>1?draw.roundTicks:draw.shortTicks
  const {versions,normalized,roles}=r.league
  assert.equal(new Set(normalized).size,4)
  const variant=r.league.variant=(cup?'Cup':'Pool')+chosen.join('Vs')
  const id=[variant,seed,rotation,ticks].join('-')
  const terrain=crypto.createHash('sha256').update(JSON.stringify(r.world.terrain)).digest('hex')
  return {r,job:{id,seed,rotation,ticks,versions,normalized,roles,terrain,chosen}}
}
function plan(top){
  assert.equal(new Set([...draw.short,...draw.rounds]).size,5)
  const jobs=top?draw.rounds.flatMap(seed=>[0,1,2,3].map(i=>build(seed,i,top).job)):
    draw.short.flatMap((seed,i)=>names.map(name=>build(seed,i,[name]).job))
  for(const j of jobs){
    const a=jobs.find(v=>v.seed===j.seed)
    assert.equal(j.terrain,a.terrain)
    if(!top){
      assert.deepEqual(j.roles,a.roles)
      assert.deepEqual(j.normalized.slice(1),a.normalized.slice(1))
    }else assert.deepEqual(j.normalized,jobs[0].normalized)
  }
  return jobs
}
function saveOnce(name,data){
  const tmp=file('scratch',name+process.pid)
  fs.writeFileSync(tmp,JSON.stringify(data,null,2)+'\n')
  try{fs.linkSync(tmp,file(name))}catch(err){if(err.code!=='EEXIST')throw err}
  finally{fs.unlinkSync(tmp)}
  assert.deepEqual(JSON.parse(fs.readFileSync(file(name))),data)
}
function report(jobs,top){
  const rows=jobs.flatMap(j=>{
    const d=read(dest(j))
    require('../four/publish.cjs').validate(j,d,true)
    assert.equal(d.frames.length,1+j.ticks/50)
    return j.roles.slice(0,top?4:1).map(i=>({seed:j.seed,rotation:j.rotation,...score(d,i)}))
  })
  const result=top?judge(rows,top):select(rows,names)
  if(!top){
    assert.deepEqual(Object.keys(draw.weights).sort(),['growth','lowDelivery','survival','tail'])
    assert(!Object.hasOwn(draw.weights,'upgrades'))
    const check=require('./robust.cjs').sensitivity(result)
    assert.deepEqual(check.top,check.exactWeightCheck)
    saveOnce('sensitivity.json',check)
  }else saveOnce('variation.json',require('./robust.cjs').finalMaps(result,top))
  saveOnce(top?'verdict.json':'selected.json',result)
  return result
}
function worker(port){
  const active=()=>fs.existsSync(file('scratch','pool.enabled'))
  if(!active()||fs.existsSync(file('verdict.json')))return
  // Never use the diagnostic replay to pick or exclude finalists. Even if the
  // old match drifted, the independent, pre-locked pool is still informative.
  if(!fs.existsSync(file('comparison.json'))){
    if(!fs.existsSync(file('observations.json')))return
    const study=require('./observations.json')
    assert(study.repeats&&study.rows.length===5&&study.rows.every(r=>r.frames===201&&r.orders===r.confirmed))
  }else assert(require('./comparison.json').baseline.same)
  let top
  for(const group of ['screen','cup']){
    if(group==='screen'&&fs.existsSync(file('selected.json'))){top=require('./selected.json').top;continue}
    if(group==='cup'&&!fs.existsSync(file('cup.json')))saveOnce('cup.json',plan(top))
    const jobs=require('./'+group+'.json')
    while(active()&&!jobs.every(j=>fs.existsSync(dest(j)))){
      if(os.freemem()<1.35*1024**3){pause(15000);continue}
      let worked=false
      for(const [i,j] of jobs.entries()){
        const base=file('scratch',j.id),claim=base+'.claim'
        if(fs.existsSync(dest(j))||fs.existsSync(dest(j)+'.lock'))continue
        try{fs.writeFileSync(claim,String(process.pid),{flag:'wx'})}
        catch(err){if(err.code==='EEXIST')continue;throw err}
        try{
          if(fs.existsSync(dest(j)))continue
          const fd=fs.openSync(base+'.log','a')
          try{
            const child=spawnSync(process.execPath,['--no-node-snapshot',__filename,'engine',group,i,port],
              {cwd:dir,windowsHide:true,stdio:['ignore',fd,fd]})
            assert.equal(child.status,0,child.error?.message||j.id+' failed')
            assert(fs.existsSync(dest(j)))
          }finally{fs.closeSync(fd)}
          worked=true
        }finally{fs.unlinkSync(claim)}
        break
      }
      if(!worked)pause(15000)
    }
    if(!active())return
    const result=report(jobs,top)
    if(group==='screen')top=result.top
  }
}
function main(){
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  const [mode,group,index,port]=process.argv.slice(2)
  fs.mkdirSync(file('scratch'),{recursive:true})
  if(mode==='plan')return saveOnce('screen.json',plan())
  if(mode==='worker')return worker(+group)
  assert.equal(mode,'engine')
  assert(['screen','cup'].includes(group))
  const row=require('./'+group+'.json')[+index]
  const {r,job}=build(row.seed,row.rotation,row.chosen)
  assert.deepEqual(row,job)
  process.argv.splice(2,process.argv.length-2,row.rotation,row.ticks,+port,row.seed,r.league.variant)
  const observe=require('../engine/run.cjs').observe(r.league)
  require('../../v22/engine.cjs').startMatch({dir,codeCache:true,match:()=>r,observe})
}
if(require.main===module)main()
module.exports={plan,build,worker,report,saveOnce,template}

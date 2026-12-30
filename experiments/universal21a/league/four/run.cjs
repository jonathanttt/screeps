'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
const draw=require('./draw.json')
const dir=__dirname
const terrain=r=>crypto.createHash('sha256').update(JSON.stringify(r.world.terrain)).digest('hex')
const ticks={smoke:500,pilot:10000,challenge:20000,defend:20000}
function roster(group){
  if(group==='pilot'||group==='smoke')return ['B','O','Counter+','C']
  if(group==='challenge')return ['E','B','Counter+','C']
  assert.equal(group,'defend')
  const best=require('./rank.cjs').rank('challenge').table.filter(r=>r.version!=='Counter+')
  return [best[0].version,'O','Counter+',best[1].version]
}
function row(group,seed,rotation,versions,r){
  const id=['Four'+group,seed,rotation,ticks[group]].join('-')
  const {normalized,roles}=r.league
  assert.deepEqual(versions,r.league.versions)
  assert.deepEqual(roles.slice().sort(),[0,1,2,3])
  assert.equal(r.candidate,roles[0])
  assert.deepEqual(roles.map(i=>r.players[i].version),versions)
  assert.equal(new Set(normalized).size,4)
  assert.equal(r.world.rooms.length,16)
  return {id,seed,rotation,versions,normalized,ticks:ticks[group],terrain:terrain(r),roles}
}
function schedule(group){
  assert(Object.hasOwn(ticks,group))
  const versions=roster(group),all=[]
  for(const seed of [draw[group]].flat()){
    const start=all.length
    for(const rotation of group==='smoke'?[0]:[0,1,2,3]){
      const r=require('./map.cjs').match(seed,rotation,versions)
      const job=row(group,seed,rotation,versions,r)
      if(all.length)assert.deepEqual(job.normalized,all[0].normalized)
      if(rotation)assert.equal(job.terrain,all[start].terrain)
      all.push(job)
    }
    if(group!=='smoke')for(const k of [0,1,2,3])assert.equal(new Set(all.slice(start).map(j=>j.roles[k])).size,4)
  }
  if(group!=='smoke'){
    const lock=path.join(dir,group+'.lock.json')
    if(fs.existsSync(lock))assert.deepEqual(JSON.parse(fs.readFileSync(lock)),all,'draw changed')
    else fs.writeFileSync(lock,JSON.stringify(all,null,2)+'\n',{flag:'wx'})
  }
  return all
}
function main(){
  const [group,index,port]=process.argv.slice(2)
  assert(Object.hasOwn(ticks,group))
  if(group==='defend')require('../diagnostic/spare.cjs').wait(+port)
  const job=(group==='smoke'?schedule(group):require('./'+group+'.lock.json'))[+index]
  if(group==='challenge')require('../../v22/pressure/trials.cjs').queued(+port)
  // Optional local scheduling override. Use each allocated port for a fixed
  // pair of blind games before its next league game, never an extra engine.
  const priority=path.join(dir,'scratch','playoff-priority.json')
  if(group==='challenge'&&fs.existsSync(priority)&&!fs.existsSync(path.join(dir,'../evolve/final-scores.json'))){
    const {base,trial}=JSON.parse(fs.readFileSync(priority))
    if(trial&&+port===base&&!fs.existsSync(path.join(dir,'../evolve/trial-scores.json'))){
      require('../evolve/trial.cjs').run(+port)
    }
    const slot=+port-base
    if(Number.isInteger(slot)&&slot>=0&&slot<4){
      const ready=()=>fs.existsSync(path.join(dir,'../evolve/scores2.json'))
      // Reserve the GA's slot if the parallel league finishes first.
      if(slot===3&&fs.existsSync(path.join(dir,'../verdict.json'))){
        while(!ready()&&fs.existsSync(priority))Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10000)
      }
      if(ready()){
        const playoff=require('../evolve/final.cjs')
        playoff.play(playoff.lock(),slot,4,+port)
      }
    }
  }
  // Reuse a league slot. An early first game checks the new observer while
  // the other slots finish qualifying. Run the remaining rotations after it.
  const ext=path.join(dir,'../diagnostic/scratch/expansion.enabled')
  const expansion=(maxGames)=>{
    if(group!=='challenge'||!fs.existsSync(ext))return
    try{require('../diagnostic/expansion.cjs').worker(+port,maxGames)}
    catch(error){
      fs.writeFileSync(path.join(dir,'../diagnostic/scratch/expansion-'+port+'.error'),error.stack)
      fs.rmSync(ext,{force:true})
    }
  }
  if(+index===16)expansion(1)
  const optIn=path.join(dir,'../diagnostic/scratch/pool.enabled')
  if(group==='challenge'&&fs.existsSync(optIn)){
    try{ require('../diagnostic/pool.cjs').worker(+port) }
    catch(error){
      // Keep frozen matches independent of optional research.
      fs.writeFileSync(path.join(dir,'../diagnostic/scratch/pool-'+port+'.error'),error.stack)
      if(fs.existsSync(optIn))fs.rmSync(optIn,{force:true})
    }
  }
  // Start one full V22 match in an existing slot to validate paid-order
  // accounting while the remaining expansion rotations run.
  const growthFlag=path.join(dir,'../diagnostic/scratch/growth.enabled')
  if(group==='challenge'&&+index===17&&fs.existsSync(growthFlag)){
    try{require('../diagnostic/expansion.cjs').worker(+port,1,'growth')}
    catch(error){
      fs.writeFileSync(path.join(dir,'../diagnostic/scratch/growth-'+port+'.error'),error.stack)
      fs.rmSync(growthFlag,{force:true})
    }
  }
  expansion()
  // Share freed slots between the direct V22 challenge and reinvestment
  // studies. If either finishes early its slots may pick up the other.
  const studies=group==='challenge'?[...(+port%2?['growth','reinvest']:['reinvest','growth']),'joint','captain']:
    group==='defend'?['lease','crown','atlas','picket','wing']:[]
  for(const study of studies){
    const flag=path.join(dir,'../diagnostic/scratch/'+study+'.enabled')
    if(!fs.existsSync(flag))continue
    try{require('../diagnostic/expansion.cjs').worker(+port,Infinity,study)}
    catch(error){
      fs.writeFileSync(path.join(dir,'../diagnostic/scratch/'+study+'-'+port+'.error'),error.stack)
      fs.rmSync(flag,{force:true})
    }
  }
  const {seed,rotation,versions}=job
  const r=require('./map.cjs').match(seed,rotation,versions)
  assert.deepEqual(job,row(group,seed,rotation,versions,r))
  const {bench,mark}=require('./bench.cjs')
  if(group==='challenge'&&+index===6&&!fs.existsSync(mark)){
    // Use this worker slot for the short ABBA trials before its next match.
    try {bench(+port)}catch(err){console.warn('Cache disabled',err.message)}
  }
  // Keep all four legs of a seed on one configuration.
  const codeCache=(group==='defend'||(group==='challenge'&&+index>=8))&&
    fs.existsSync(mark)&&JSON.parse(fs.readFileSync(mark)).enable===true
  const variant='Four'+group
  r.league.variant=variant
  process.argv.splice(2,process.argv.length-2,rotation,job.ticks,port,seed,variant)
  const observe=require('../engine/run.cjs').observe(r.league)
  require('../../v22/engine.cjs').startMatch({dir,codeCache,match:()=>r,observe})
}
module.exports={schedule,ticks,roster}
if(require.main===module)main()

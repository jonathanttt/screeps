'use strict'
// Separate scheduling probe. Replay the same opening twice at each host
// concurrency. Keep the official engine, physics, tick barrier and four
// scripts unchanged. Do not compare these short runs as strategy results.
const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto')
const base=require('./pursuit-Dry-lock.json').find(j=>j.index===1)
const ticks=2000
const job={...base,id:base.id.replace(/-20000$/,'-'+ticks),ticks}
function location(workers,trial){
  assert([1,2].includes(workers)&&[1,2].includes(trial))
  const key='schedule-'+workers+'-'+trial
  const dir=path.join(__dirname,'scratch','pursuit',key)
  return {key,dir,done:path.join(dir,'results',job.id+'.json.gz')}
}
function jobs(){
  return [1,2].flatMap(trial=>[1,2].map(w=>({...location(w,trial),args:['run',w,trial],script:'schedule-probe.cjs'})))
}
function project(all,owner){
  // Exclude account/object IDs, but keep unit names, body, room, fatigue,
  // position, source stock, energy in transit, structures and construction.
  return all.map(o=>JSON.stringify([o.type,owner(o),o.room,o.x,o.y,o.name,o.hits,o.energy,
    o.store?.energy,o.fatigue,o.level,o.progress,o.structureType,o.body?.map(p=>p.type),!!o.spawning])).sort()
}
function run(workers,trial,port){
  const {r,job:locked}=require('./pursuit.cjs').build(1,'Dry')
  assert.deepEqual(locked,base)
  const {dir}=location(workers,trial)
  const league=require('../engine/run.cjs').observe(r.league),history=[]
  process.argv.splice(2,process.argv.length-2,job.rotation,ticks,port,job.seed,r.league.variant)
  require('../../v22/engine.cjs').startMatch({workers,dir,codeCache:true,match:()=>r,observe(ctx){
    league(ctx)
    const {tick,result,all,owner}=ctx
    history.push(crypto.createHash('sha256').update(project(all,owner).join('\n')).digest('hex'))
    if(tick===ticks)result.schedule={workers,trial,history}
  }})
}
function compare(){
  const {validate}=require('../four/publish.cjs'),{read}=require('../engine/score.cjs')
  const data=jobs().map(({done,args:[,workers,trial]})=>{
    const d=validate(job,read(done),true)
    assert.deepEqual(d.players.map(p=>p.hash),job.hashes)
    assert.equal(d.schedule.trial,trial)
    assert.equal(d.schedule.workers,workers)
    assert.equal(d.schedule.history.length,ticks)
    return d
  })
  return [[0,2],[1,3],[0,1],[2,3]].map(([x,y])=>{
    const a=data[x],b=data[y]
    const samples=a.frames.find((f,i)=>f.scores.some((s,k)=>s.upgrades!==b.frames[i].scores[k].upgrades||
      f.flow[k].delivered!==b.frames[i].flow[k].delivered))
    let movement
    for(const [i,f] of a.frames.entries()){
      // Preserve multiplicity and ignore database row order and object IDs.
      const units=g=>g.creeps.map(([p,k,x,y,role])=>[a.players[p].version,a.rooms[k],x,y,role])
      const left=units(f),right=units(b.frames[i])
      for(let n=left.length-1;n>=0;n--){
        const hit=right.findIndex(r=>JSON.stringify(r)===JSON.stringify(left[n]))
        if(hit>=0){left.splice(n,1);right.splice(hit,1)}
      }
      if(left.length||right.length){movement={tick:f.tick,left,right};break}
    }
    return {movement:movement??null,a:[a.schedule.workers,a.schedule.trial],b:[b.schedule.workers,b.schedule.trial],
      divergence:a.schedule.history.findIndex((v,i)=>v!==b.schedule.history[i])+1||null,
      economy:samples?.tick??null}
  })
}
module.exports={project,location,jobs,compare}
if(require.main===module){
  if(process.argv[2]==='run')run(...process.argv.slice(3).map(Number))
  else if(process.argv[2]==='compare'){
    const r={job,comparisons:compare()}
    require('node:fs').writeFileSync(path.join(__dirname,'schedule-results.json'),JSON.stringify(r)+'\n')
    console.log(JSON.stringify(r.comparisons))
  }
  else console.table(jobs().map(x=>x.key))
}

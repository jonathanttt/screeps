'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const {spawnSync}=require('node:child_process')
const {match,hash}=require('../four/map.cjs')
const {select}=require('./genes.cjs')
const draw=require('./holdout-draw.json')
const file=(...names)=>path.join(__dirname,...names)
const dest=j=>file('results',j.id+'.json.gz')
const terrain=r=>crypto.createHash('sha256').update(JSON.stringify(r.world.terrain)).digest('hex')
function build(seed,rotation,candidate){
  // First seat inherits E's whole package, before modifying its two policies.
  const r=match(seed,rotation,['E','O','B','C'])
  const old=match(seed,rotation,['A',...draw.rivals])
  const seat=r.candidate
  assert.deepEqual(r.league.roles,old.league.roles)
  assert.equal(terrain(r),terrain(old))
  const m=require('./tech.cjs').apply(require('./pressure.cjs').apply({...r.modules[seat]},candidate),candidate)
  const home=r.world.rooms[r.players[seat].room]
  const norm=Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(home,'*')]))
  assert(!/[WE]\d+[NS]\d+/.test(JSON.stringify(norm)))
  old.modules[seat]=m
  old.players[seat]={...r.players[seat],version:candidate.name,hash:hash(m)}
  old.league.normalized[0]=hash(norm)
  old.league.versions[0]=candidate.name
  old.remoteHash=hash(m)
  assert.equal(new Set(old.league.normalized).size,4)
  return old
}
function plan(generation,table){
  const name=table.find(x=>x.version!=='E').version
  const k=generation.candidates.findIndex(c=>c.name===name)
  assert(k>=0)
  const c=generation.candidates[k],ticks=draw.ticks,jobs=[]
  const seeds=require('./draw.json').seeds
  assert.equal(draw.seeds[0],seeds[3])
  assert.equal(new Set([...seeds.slice(0,3),...draw.seeds]).size,5)
  for(const seed of draw.seeds)for(const rotation of [0,1,2,3]){
    const r=build(seed,rotation,c)
    const {normalized,roles,versions}=r.league
    assert.equal(normalized[0],generation.jobs[0].normalized[k])
    assert.equal(normalized[1],generation.jobs[0].normalized[3])
    if(jobs.length)assert.deepEqual(normalized,jobs[0].normalized)
    const id=['Playoff',seed,rotation,ticks].join('-')
    jobs.push({id,seed,rotation,ticks,roles,versions,normalized,terrain:terrain(r)})
  }
  for(const seed of draw.seeds)for(const i of [0,1,2,3])
    assert.deepEqual(jobs.filter(r=>r.seed===seed).map(r=>r.roles[i]).sort(),[0,1,2,3])
  return {candidate:c,jobs}
}
function lock(){
  const g=require('./generation2.json'),score=require('./scores2.json')
  const table=select(score.games)
  assert.deepEqual(table,score.table)
  const data=plan(g,table)
  immutable('final.json',data)
  return data
}
function immutable(name,data){
  const tmp=file('scratch',name+'.'+process.pid)
  fs.writeFileSync(tmp,JSON.stringify(data,null,2)+'\n')
  try{fs.linkSync(tmp,file(name))}catch(err){if(err.code!=='EEXIST')throw err}
  finally{fs.unlinkSync(tmp)}
  assert.deepEqual(JSON.parse(fs.readFileSync(file(name))),data)
}
function verdict(games,name){
  const rounds=draw.seeds.map(seed=>{
    const group=games.filter(g=>g.seed===seed)
    assert.deepEqual(group.map(g=>g.rotation).sort(),[0,1,2,3])
    const table=select(group).sort((a,b)=>b.score-a.score)
    const hero=table.find(r=>r.version===name)
    const best=table.find(r=>r.version!==name)
    return {seed,table,bestRival:best.version,lead:hero.score-best.score,win:hero.score>best.score}
  })
  return {name,rounds,repeat:rounds.every(r=>r.win)}
}
function report(data){
  const read=require('../engine/score.cjs').read,game=require('./arena.cjs').game
  if(!data.jobs.every(j=>fs.existsSync(dest(j))))return null
  const games=data.jobs.map(j=>game(read(dest(j)),j))
  const result={...verdict(games,data.candidate.name),games}
  immutable('final-scores.json',result)
  return result
}
function play(data,slot=0,count=1,port=39647){
  assert(Number.isInteger(slot)&&slot>=0&&slot<count&&[1,2,4].includes(count))
  for(const [i,j] of data.jobs.entries()){
    if(i%count!==slot||fs.existsSync(dest(j)))continue
    while(os.freemem()<1.35*1024**3)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15000)
    assert(!fs.existsSync(dest(j)+'.lock'))
    const fd=fs.openSync(file('scratch',j.id+'.log'),'a')
    try{
      console.log('start',j.id,port)
      const p=spawnSync(process.execPath,['--no-node-snapshot',__filename,'engine',i,port],
        {cwd:__dirname,windowsHide:true,stdio:['ignore',fd,fd]})
      assert.equal(p.status,0,p.error?.message||j.id+' failed')
    }finally{fs.closeSync(fd)}
    require('./arena.cjs').game(require('../engine/score.cjs').read(dest(j)),j)
  }
  return report(data)
}
function main(){
  const [mode,index,port]=process.argv.slice(2)
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  if(mode==='engine'){
    // A local opt-in diagnostic borrows this worker before the match starts.
    // All scheduled games keep their original programs, seats and horizon.
    if(fs.existsSync(file('../diagnostic/scratch/priority.json')))
      require('../diagnostic/run.cjs').intercept(+index,+port)
    const {candidate,jobs}=require('./final.json'),job=jobs[+index]
    const r=build(job.seed,job.rotation,candidate)
    assert.deepEqual(r.league.normalized,job.normalized)
    assert.deepEqual(r.league.roles,job.roles)
    assert.equal(terrain(r),job.terrain)
    const variant='Playoff'
    r.league.variant=variant
    process.argv.splice(2,process.argv.length-2,job.rotation,job.ticks,+port,job.seed,variant)
    const observe=require('../engine/run.cjs').observe(r.league)
    return require('../../v22/engine.cjs').startMatch({dir:__dirname,codeCache:true,match:()=>r,observe})
  }
  assert(['plan','play','report'].includes(mode))
  const data=lock()
  const result=mode==='play'?play(data):report(data)
  if(result)for(const round of result.rounds)console.table(round.table)
  else console.log('Pending',data.jobs.filter(j=>!fs.existsSync(dest(j))).length)
}
if(require.main===module)main()
module.exports={build,plan,lock,verdict,play,report}

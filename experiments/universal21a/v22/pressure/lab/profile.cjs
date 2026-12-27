'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {stats,describe}=require('../../meter.cjs')
const versions=['V18.C6','V22','V22.Build','V22.Scale']
function bind(version,baseline,home){
  if(version==='V22.Bid'||version==='V22.Restore')return require('../../bid.cjs').apply(bind('V22.Scale',baseline,home),version==='V22.Restore')
  assert(versions.includes(version))
  if(version==='V18.C6')return baseline
  const {r,job}=require('../../../league/diagnostic/growth.cjs').build(729399555,0)
  const i=r.players.findIndex(p=>p.version===version)
  const from=r.world.rooms[r.players[i].room]
  const m=Object.fromEntries(Object.entries(r.modules[i]).map(([k,s])=>[k,s.replaceAll(from,home)]))
  const normalized=Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(home,'*')]))
  assert.equal(require('../../../league/four/map.cjs').hash(normalized),job.normalized[job.versions.indexOf(version)])
  return m
}
// Runs in the local engine runner, outside the sandbox. Buffer only the two
// accounting fields. No change to intents, scheduling, or the user's script.
function record(engine,file,limit){
  const rows=[]
  engine.on('runnerLoopStage',(stage,result)=>{
    if(stage!=='saveResultStart'||result?.username!=='Colony')return
    rows.push([result.usedCleanTime,result.intentsCpu])
    if(rows.length===limit)require('node:fs').writeFileSync(file,JSON.stringify(rows))
  })
}
function summary(samples,loop,modules,times){
  assert.equal(times.length,loop.length)
  assert.equal(samples.length,loop.length)
  assert([259,900].includes(samples.length))
  for(const [i,s] of samples.entries()){
    assert.equal(s.memory,loop[i].memory)
    const [runtime,intents]=times[i]
    assert(Number.isFinite(runtime)&&Number.isFinite(intents))
    // The driver reads its CPU clock a second time for usedCleanTime.
    // A sample can cross an integer boundary between the two reads.
    assert(Math.abs(s.cpu-(runtime+intents))<=1)
    loop[i].runtime=runtime
    loop[i].intents=intents
    assert(Number.isFinite(s.cpu)&&Number.isFinite(loop[i].cpu))
  }
  const periods={}
  for(const [phase,from,to] of [['warmup',1,30],['peace',31,259],['north',260,539],['raid',540,710],['after',711,900],['warm',31,900]]){
    if(to>loop.length)continue
    const rows=loop.slice(from-1,to)
    const window=samples.slice(from-1,to)
    periods[phase]={from,to,...describe(window),refill20:+(20-stats(window.map(x=>x.cpu)).mean).toFixed(3),northUnits:stats(rows.map(x=>x.north)),
      runtime:stats(rows.map(x=>x.runtime)),intents:stats(rows.map(x=>x.intents)),loop:stats(rows.map(x=>x.cpu)),units:stats(rows.map(x=>x.units))}
  }
  return {modules:Object.keys(modules).length,chars:Object.values(modules).join('').length,cold:samples[0],all:describe(samples),periods}
}
function suite(port,freight=false){
  const root=path.join(__dirname,'scratch')
  fs.mkdirSync(root,{recursive:true})
  const dir=fs.mkdtempSync(path.join(root,'cpu-'))
  console.log(dir)
  const rows=[]
  const loads=freight?['freight']:['north','crew','home']
  for(const load of loads)for(const version of freight?['V22.Scale','V22.Bid','V22.Restore']:versions){
    const long=load==='north'||freight
    const child=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',path.join(__dirname,'run.cjs'),'PROFILE',long?900:259,port,version,load==='north'?'siege':'peace',dir,load],
      {windowsHide:true,stdio:'inherit'})
    if(child.error)throw child.error
    assert.equal(child.status,0,version)
    const {code,performance,summary,engine,scenario,snapshot,births}=JSON.parse(fs.readFileSync(path.join(dir,version+'-'+load+'.json')))
    rows.push({version,load,code,performance,summary,engine,scenario,snapshot})
    console.log(version,load,performance.periods.peace.cpu)
    if(load==='freight')console.log(JSON.stringify(births))
  }
  fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(rows,null,2)+'\n')
}
if(require.main===module)suite(Number(process.argv[2]||38870),process.argv[3]==='freight')
module.exports={bind,summary,versions,record}

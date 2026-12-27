'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {read}=require('../engine/score.cjs')
const dir=path.join(__dirname,'scratch','speed')
const mark=path.join(__dirname,'speed.json')
const seed=require('./draw.json').smoke
const settings=['B','O','Counter+','C']
function trial(port,index){
  const on=[1,2].includes(index)
  const r=require('./map.cjs').match(seed,0,settings)
  const variant='Speed'+index
  process.argv.splice(2,process.argv.length-2,0,500,port,seed,variant)
  require('../../v22/engine.cjs').startMatch({dir,codeCache:on,cacheLog:path.join(dir,'cache'+index+'.json'),
    match:()=>r,observe:require('../engine/run.cjs').observe(r.league)})
}
function bench(port){
  fs.mkdirSync(dir,{recursive:true})
  const trials=[]
  for(const i of [0,1,2,3]){
    const record=path.join(dir,'results','Speed'+i+'-'+seed+'-0-500.json.gz')
    const logpath=path.join(dir,i+'.log')
    if(!fs.existsSync(record)){
      const child=spawnSync(process.execPath,['--no-node-snapshot',__filename,port,i],{windowsHide:true,encoding:'utf8',timeout:180000})
      fs.writeFileSync(logpath,(child.stdout||'')+(child.stderr||''))
      assert.equal(child.status,0,'benchmark failed, see '+logpath)
    }
    const d=read(record),log=fs.readFileSync(logpath,'utf8')
    const end=JSON.parse(log.split(/\r?\n/).find(s=>s.startsWith('{"rotation"')&&s.includes('"tick":500,')))
    assert(d.engine==='4.4.3'&&d.seed===seed&&d.recorded===500&&d.complete&&d.frames.length===11)
    const cached=i===1||i===2
    assert.equal(!!d.fixedCodeCache,cached)
    const lookup=cached?JSON.parse(fs.readFileSync(path.join(dir,'cache'+i+'.json'))):null
    if(cached)assert(lookup.hits>1200&&lookup.reads>=9)
    const trial={cached,tps:end.tps,lookup,normalized:d.league.normalized,
      samples:d.players.map(p=>[p.stats.harvest,p.stats.upgrades,p.stats.remoteHarvest])}
    if(i)assert.deepEqual(trial.normalized,trials[0].normalized)
    trials.push(trial)
  }
  const tps=on=>2/trials.filter(t=>t.cached===on).reduce((s,t)=>s+1/t.tps,0)
  const baseline=tps(false),cached=tps(true)
  const same=trials.every(t=>JSON.stringify(t.samples)===JSON.stringify(trials[0].samples))
  const report={seed,ticks:500,baseline,cached,gain:cached/baseline-1,trials,enable:same&&cached>baseline*1.05}
  fs.writeFileSync(mark,JSON.stringify(report,null,2)+'\n')
  return report
}
if(require.main===module){
  const [port,index]=process.argv.slice(2)
  if(index===undefined)console.log(bench(+port))
  else trial(+port,+index)
}
module.exports={bench,mark}

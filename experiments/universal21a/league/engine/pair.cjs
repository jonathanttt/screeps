'use strict'
// Sequential games, distinct engine processes. A partial replay never fills
// a missing leg. A completed leg may be reused only with matching programs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {match,key,verifyPair}=require('./match.cjs')
const {read,compare}=require('./score.cjs')
function runPair(seed,rotation,a,b,ticks,port){
  assert(Number.isInteger(ticks)&&ticks>=100&&ticks<=70000&&ticks%50===0)
  assert(Number.isInteger(port)&&port>=39000&&port<=41000)
  const configs=[0,1].map(leg=>{
    const r=match(seed,rotation,leg,a,b)
    return {seed,rotation,terrain:r.world.terrain,league:r.league,players:r.players}
  })
  verifyPair(...configs)
  const data=configs.map(({league,players,terrain},leg)=>{
    const name=[key(a,b,leg),seed,rotation,ticks].join('-')
    const file=path.join(__dirname,'results',name+'.json.gz')
    if(!fs.existsSync(file)){
      assert(!fs.existsSync(file+'.lock'),name+' currently locked')
      const task=spawnSync(process.execPath,['--no-node-snapshot',path.join(__dirname,'run.cjs'),seed,rotation,leg,a,b,ticks,port],{
        stdio:'inherit',windowsHide:true,env:{...process.env,LEAGUE_LOCK:JSON.stringify(league.normalized)}})
      if(task.error)throw task.error
      assert.equal(task.status,0,name+' failed')
    }
    const d=read(file)
    assert.equal(d.seed,seed)
    assert.equal(d.rotation,rotation)
    assert.equal(d.limit,ticks)
    assert.deepEqual(d.league,league)
    assert.deepEqual(d.terrain,terrain)
    assert.deepEqual(d.players.map(p=>[p.room,p.spawn,p.hash]),players.map(p=>[p.room,p.spawn,p.hash]))
    return d
  })
  const report=compare(...data)
  const file=path.join(__dirname,'results',[a+'-vs-'+b,seed,rotation,ticks].join('-')+'.pair.json')
  fs.writeFileSync(file+'.tmp',JSON.stringify(report,null,2)+'\n')
  fs.renameSync(file+'.tmp',file)
  return report
}
if(require.main===module){
  const [seed,rotation,a,b,ticks,port]=process.argv.slice(2)
  const report=runPair(+seed,+rotation,a,b,+ticks,+port)
  console.table(report.rows)
  console.log('G gap',report.scoreGap,'last',report.tailTicks,'tick income gap',report.tailGap)
}
module.exports={runPair}

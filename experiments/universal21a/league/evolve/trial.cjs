'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process'),os=require('node:os')
const {race}=require('./race.cjs'),{hash}=require('../four/map.cjs')
const {apply}=require('./wedge.cjs')
const control=require('./generation0.json')
const file=(...p)=>path.join(__dirname,...p)
function build(rotation){
  const j=control.jobs[rotation]
  const r=race(j.seed,rotation,control.candidates)
  assert.deepEqual(r.league.normalized,j.normalized)
  const src=r.league.roles[1],home=r.world.rooms[r.players[src].room]
  const bind=(m,a,b)=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,v.replaceAll(a,b)]))
  for(const [i,name] of [[0,'Wedge'],[2,'WedgePlus']]){
    const seat=j.roles[i],p=r.players[seat],to=r.world.rooms[p.room]
    const m=bind(apply(r.modules[src],i===2),home,to)
    const norm=bind(m,to,'*')
    assert(!/[WE]\d+[NS]\d+/.test(JSON.stringify(norm)))
    r.modules[seat]=m
    p.hash=hash(m)
    p.version=r.league.versions[i]=name
    r.league.normalized[i]=hash(norm)
  }
  r.remoteHash=r.players[r.candidate].hash
  r.league.variant='Wedge'
  return r
}
function plan(){
  const rows=control.jobs.map(j=>{
    const {versions,normalized,roles}=build(j.rotation).league
    assert.deepEqual(roles,j.roles)
    return {...j,id:j.id.replace('Evolve0','Wedge'),versions,normalized}
  })
  assert.equal(new Set(rows[0].normalized).size,4)
  for(const r of rows)assert.deepEqual(r.normalized,rows[0].normalized)
  return rows
}
function run(port){
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  const jobs=require('./trial.json')
  assert.deepEqual(plan(),jobs)
  const games=[]
  for(const j of jobs){
    const dest=file('results',j.id+'.json.gz')
    if(!fs.existsSync(dest)){
      assert(!fs.existsSync(dest+'.lock'))
      while(os.freemem()<1.35*1024**3)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15000)
      const fd=fs.openSync(file('scratch',j.id+'.log'),'a')
      try{
        const p=spawnSync(process.execPath,['--no-node-snapshot',__filename,'engine',j.rotation,port],
          {cwd:__dirname,windowsHide:true,stdio:['ignore',fd,fd]})
        assert.equal(p.status,0,p.error?.message||j.id+' failed')
      }finally{fs.closeSync(fd)}
    }
    const d=require('../engine/score.cjs').read(dest)
    games.push(require('./arena.cjs').game(d,j))
  }
  const table=require('./genes.cjs').select(games)
  fs.writeFileSync(file('trial-scores.json'),JSON.stringify({games,table},null,2)+'\n')
  console.table(table)
}
if(require.main===module){
  const [mode,index,port]=process.argv.slice(2)
  if(mode==='plan')fs.writeFileSync(file('trial.json'),JSON.stringify(plan(),null,2)+'\n',{flag:'wx'})
  else if(mode==='play')run(39661)
  else{
    assert.equal(mode,'engine')
    const j=require('./trial.json')[+index],r=build(+index)
    assert.deepEqual(j.normalized,r.league.normalized)
    process.argv.splice(2,process.argv.length-2,+index,j.ticks,+port,j.seed,'Wedge')
    const observe=require('../engine/run.cjs').observe(r.league)
    require('../../v22/engine.cjs').startMatch({dir:__dirname,codeCache:true,match:()=>r,observe})
  }
}
module.exports={plan,build,run}

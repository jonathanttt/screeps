'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {compile,hash}=require('../lab/base.cjs')
const modules=compile().modules
const variants={BASE:modules,TOWER:require('../tower.cjs').apply(modules),MICRO:require('./patch.cjs').apply(modules)}
const out=[]
for(const [trial,clock] of Object.entries(require('./timings.json')))for(const [arm,m] of Object.entries(variants)){
  const file=path.join(__dirname,'results',arm+'-'+trial+'.json')
  if(!fs.existsSync(file)){
    const job=spawnSync(process.execPath,['--no-node-snapshot','run.cjs',arm,'38878','siege',trial],
      {cwd:__dirname,windowsHide:true,encoding:'utf8'})
    if(job.status!==0)throw Error(job.stderr+' '+job.stdout.slice(-500))
  }
  const r=JSON.parse(fs.readFileSync(file))
  assert.deepEqual(r.clock,clock)
  assert.equal(r.variant,arm)
  assert.equal(r.code,hash(JSON.stringify(m)))
  assert.equal(r.engine,'4.4.3')
  assert.equal(r.frames.length,900)
  assert.equal(r.units.filter(u=>u.side===1&&u.role==='screen').length,1)
  assert.equal(r.units.filter(u=>u.side===1&&u.role==='breach').length,4)
  const row={trial,arm,code:r.code,paused:r.frames.filter(f=>f.pause).length,...r.summary}
  console.log(trial,arm,row.paused,row.upgrades,row.attackDeaths,row.damage,row.towers)
  out.push(row)
}
fs.writeFileSync(path.join(__dirname,'stress.json'),JSON.stringify(out,null,2)+'\n')

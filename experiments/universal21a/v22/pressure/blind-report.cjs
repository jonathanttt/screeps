'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('./lab/base.cjs')
const {jobs,arms,clocks}=require('./blindside.cjs')
const {aggregate,traffic}=require('./gate-report.cjs')
const {read,build,row}=require('./trials.cjs')
function report(){
  const scripts=Object.fromEntries(arms.map(arm=>[arm,hash(JSON.stringify(build(arm)))]))
  const rows=jobs.map(({arm,trial})=>{
    const d=read(arm,trial),r={...row(d),...traffic(d)}
    assert.equal(d.snapshot,85112700)
    assert.equal(r.code,scripts[arm])
    assert.equal(d.frames[0].stock,2883)
    assert.deepEqual(d.frames[0].towers.map(t=>t[3]),[250,250])
    if(d.clock.raid>900){
      assert.equal(r.shots,0)
      r.before=null;r.beforeFill=null;r.noTower=null
    }
    return r
  })
  const groups=Object.fromEntries(['war','safe'].map(k=>[k,aggregate(rows.filter(r=>(clocks[r.trial].raid<=900)===(k==='war')),arms)]))
  assert(groups.war.every(r=>r.n===3)&&groups.safe.every(r=>r.n===2))
  const data={clocks,rows,...groups}
  assert.deepEqual(JSON.parse(JSON.stringify(data)),data)
  const file=path.join(__dirname,'blind-results.json')
  if(fs.existsSync(file))assert.deepEqual(JSON.parse(fs.readFileSync(file)),data)
  else fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
  return data
}
module.exports={report}
if(require.main===module){const d=report();console.table(d.war);console.table(d.safe)}

'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('./lab/base.cjs')
const {aggregate,traffic}=require('./gate-report.cjs')
const {read,build,row,scenarios}=require('./trials.cjs')
const {compare}=require('./dispatch-report.cjs')
const arms=['Yield4','VRelay','Shield']
function report(){
  const rows=[],repeat={}
  for(const arm of arms){
    const code=hash(JSON.stringify(build(arm)))
    repeat[arm]=compare(read(arm,'calm'),read(arm,'peace'))
    for(const [trial,clock] of Object.entries(scenarios)){
      if(trial==='peace')continue // repeated calm condition, no double weighting
      const d=read(arm,trial)
      assert.equal(d.code,code)
      assert.equal(d.snapshot,85112700)
      const r={...row(d),...traffic(d)}
      if(clock.raid>900){
        assert.equal(r.shots,0)
        r.before=null;r.beforeFill=null;r.noTower=null
      }
      rows.push(r)
    }
  }
  const war=rows.filter(r=>scenarios[r.trial].raid<=900)
  const window=r=>scenarios[r.trial].raid-scenarios[r.trial].screen
  const sets={war,short:war.filter(r=>window(r)<100),long:war.filter(r=>window(r)>=100),
    calm:rows.filter(r=>r.trial==='calm'),feint:rows.filter(r=>r.trial==='feint')}
  const groups=Object.fromEntries(Object.entries(sets).map(([name,list])=>[name,aggregate(list,arms)]))
  assert(groups.war.every(r=>r.n===10))
  assert(groups.short.every(r=>r.n===3))
  assert(groups.long.every(r=>r.n===7))
  const data={arms,repeat,groups,rows}
  assert.deepEqual(JSON.parse(JSON.stringify(data)),data)
  const file=path.join(__dirname,'split-results.json')
  if(fs.existsSync(file))assert.deepEqual(JSON.parse(fs.readFileSync(file)),data)
  else fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
  return data
}
module.exports={report}
if(require.main===module){const d=report();for(const [k,group] of Object.entries(d.groups))console.log(k,group.map(r=>[r.arm,r.held,r.n,r.deaths,r.upgrades,r.delivered,r.damage,r.stock,r.weakest]));console.log(d.repeat)}

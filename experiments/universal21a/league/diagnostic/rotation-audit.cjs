'use strict'
// Only include full rotations. Do not average the extra failure-only matches
// into a seat baseline. The three reference players trade starting rooms.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {validate}=require('../four/publish.cjs'),{read}=require('../engine/score.cjs')
const {file}=require('./pursuit.cjs'),{sample}=require('./reach-report.cjs')
const {paired}=require('./greed-report.cjs')
const controls=['Long','Greed','Clear']
function build(){
  const baseline=require('./pursuit-Long-lock.json')
  const report=[]
  for(const v of controls){
    const list=require('./pursuit-'+v+'-lock.json')
    assert.deepEqual(list.map(j=>j.index).sort(),[0,1,2,3,4,5,6,7])
    for(const j of list){
      if(v!==controls[0])paired(baseline.find(k=>k.index===j.index),j)
      assert.deepEqual(j.normalized.slice(0,3),baseline[0].normalized.slice(0,3))
      const d=validate(j,read(file(j.id)),true)
      assert.deepEqual(d.players.map(p=>p.hash),j.hashes)
      for(const [i,p] of d.players.entries()){
        const room=d.rooms[p.room],a=baseline.find(a=>a.seed===j.seed&&a.home===room)
        assert(a&&a.seat===i)
        assert.deepEqual(p.spawn,d.players[0].spawn)
        for(const k of ['coords','controllers'])assert.deepEqual(d[k][p.room],d[k][d.players[0].room])
        const series=[5000,10000,15000,20000].map(t=>{
          const {net,score,local,delivered,mined,military,spawn,upgrades,lost,truck}=sample(d,i,t)
          return {net,score,local,delivered,mined,military,spawn,upgrades,lost,truck}
        })
        const others=d.players.map((_,z)=>z).filter(z=>z!==i).map(z=>sample(d,z,20000).score)
        report.push({trial:j.index,index:a.index,v,room,seat:i,seed:j.seed,player:p.version,series,rival:Math.max(...others)})
      }
    }
  }
  for(const j of baseline){
    const room=report.filter(r=>r.index===j.index)
    assert.equal(room.length,12)
    for(const v of controls)assert.deepEqual(room.filter(r=>r.v===v).map(r=>r.player).sort(),[v,...baseline[0].versions.slice(0,3)].sort())
  }
  return report
}
if(require.main===module){
  const report=build()
  fs.writeFileSync(path.join(__dirname,'rotation-results.json'),JSON.stringify(report)+'\n')
  console.log(report.length,'player histories')
}
module.exports={build}

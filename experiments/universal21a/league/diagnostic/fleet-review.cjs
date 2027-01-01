'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
function record(f,i){
  const budget=f.cost[i],army=f.account.sides[i]
  return {tick:f.tick,cars:f.creeps.filter(c=>c[0]===i&&c[4]==='rc').length,
    born:budget.remoteCarCount,paid:budget.remoteCars,spawn:budget.spawn,
    military:army.escortCost+army.raidCost,del:f.flow[i].delivered,
    removals:f.account.combat.reduce((s,a)=>s+a[i].removed,0)}
}
function block(a,b){
  assert.equal(b.tick-a.tick,1500)
  const delta={}
  for(const k of ['born','paid','spawn','military','del','removals']){
    delta[k]=b[k]-a[k]
    assert(delta[k]>=0)
  }
  return {from:a.tick,to:b.tick,start:a.cars,end:b.cars,...delta}
}
// One maximum contraction per seat. The adjacent windows must be complete.
// Never count overlapping 50-tick samples as independent games.
function window(frames){
  let max=-Infinity,chosen
  for(let i=60;i+30<frames.length;i++){
    const loss=frames[i-30].cars-frames[i].cars
    if(loss<=max)continue
    max=loss
    chosen=i
  }
  assert(chosen>=60)
  const steps=[-30,0,30].map(k=>block(frames[chosen+k-30],frames[chosen+k]))
  return {loss:max,steps}
}
function review(study){
  assert(['lifeline','landing'].includes(study))
  const jobs=require('./'+study+'-lock.json')
  const rows=[]
  for(const j of jobs){
    const d=read(path.join(__dirname,'results',j.id+'.json.gz'))
    validate(j,d,true)
    for(const [watch,i] of j.roles.entries()){
      const p=d.players[i]
      const samples=d.frames.slice(1).map(f=>record(f,i))
      const report=window(samples)
      rows.push({seed:j.seed,rotation:j.rotation,version:p.version,room:d.rooms[p.room],watch,...report})
    }
  }
  assert.equal(rows.length,32)
  return rows
}
if(require.main===module){
  const study=process.argv[2]
  const data=review(study)
  require('./pool.cjs').saveOnce(study+'-fleet.json',data)
  for(const v of [...new Set(data.map(r=>r.version))]){
    const rows=data.filter(r=>r.version===v).sort((a,b)=>b.loss-a.loss)
    console.log(v,rows.map(r=>r.loss).join(','),rows.filter(r=>r.loss>=10&&r.steps[1].removals===0).length)
  }
}
module.exports={block,window,review}

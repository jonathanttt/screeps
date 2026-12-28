'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {schedule,additional,gateArms,read,build,row}=require('./trials.cjs')
const {hash}=require('./lab/base.cjs')
const roster=[...gateArms,'Range']
// Count north -> home -> north and home -> north -> home in consecutive
// ticks. Count every reversal, including overlapping triples. Require the
// same unit ID throughout. A cross-room move by itself is not a reversal.
function traffic({units,frames,orders}){
  const last=new Map(),reversals={},holds={},yields={}
  for(const f of frames)for(const [id,room,,,,,,,,order] of f.creeps){
    const unit=units[id]
    if(unit.side!==0||unit.role!=='rc')continue
    const prev=last.get(id)
    if(prev?.tick===f.tick-1&&prev.room!==room&&prev.crossed)
      reversals[id]=(reversals[id]||0)+1
    if(orders[order]?.reason==='gate-watch')holds[id]=(holds[id]||0)+1
    if(orders[order]?.reason==='yield-exit')yields[id]=(yields[id]||0)+1
    last.set(id,{tick:f.tick,room,crossed:prev?.tick===f.tick-1&&prev.room!==room})
  }
  const sum=map=>Object.values(map).reduce((s,x)=>s+x,0)
  return {reversals:sum(reversals),reversingCars:Object.keys(reversals).length,heldTicks:sum(holds),...(sum(yields)?{yieldTicks:sum(yields)}:{})}
}
function aggregate(rows,arms=roster){
  return arms.map(arm=>{
    const group=rows.filter(r=>r.arm===arm)
    assert(group.length)
    assert.equal(new Set(group.map(r=>r.trial)).size,group.length)
    const sum=k=>group.reduce((n,r)=>n+r[k],0)
    const avg=k=>sum(k)/group.length
    return {arm,n:group.length,...(group.some(r=>r.yieldTicks)?{yieldTicks:group.reduce((n,r)=>n+(r.yieldTicks||0),0)}:{}),held:group.filter(r=>r.loss===null&&r.towers===2).length,
      reversals:sum('reversals'),heldTicks:sum('heldTicks'),deaths:sum('deaths'),deathCost:sum('deathCost'),
      damage:avg('damage'),upgrades:avg('upgrades'),weakest:Math.min(...group.map(r=>r.upgrades)),
      stock:avg('stock'),delivered:avg('delivered'),cpu:avg('cpu')}
  })
}
function report(study='gate'){
  const t=require('./trials.cjs')
  const arms={gate:roster,traffic:t.trafficArms,rally:t.rallyArms}[study]
  assert(Array.isArray(arms))
  const rows=[]
  for(const arm of arms){
    const code=hash(JSON.stringify(build(arm)))
    for(const trial of Object.keys(schedule)){
      const d=read(arm,trial)
      assert.equal(d.code,code)
      assert.equal(d.snapshot,85112700)
      const r={...row(d),...traffic(d)}
      if(gateArms.includes(arm)&&arm!=='Gate')assert.equal(r.heldTicks,0)
      rows.push(r)
    }
  }
  const war=rows.filter(r=>r.trial!=='peace')
  const data={schedule,war:aggregate(war,arms),seen:aggregate(war.filter(r=>!additional[r.trial]),arms),
    fresh:aggregate(war.filter(r=>additional[r.trial]),arms),peace:aggregate(rows.filter(r=>r.trial==='peace'),arms),rows}
  const file=path.join(__dirname,study+'-results.json')
  if(fs.existsSync(file))assert.deepEqual(JSON.parse(fs.readFileSync(file)),data)
  else fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
  return data
}
if(require.main===module){
  const r=report(process.argv[2])
  for(const k of ['seen','fresh','war','peace'])console.table(r[k])
}
module.exports={traffic,aggregate,report,roster}

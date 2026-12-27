'use strict'
// Publish only aggregates and charge confirmations, never raw Memory or IDs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {versions}=require('./profile.cjs')
function report(cpu,freight){
  let engine,snapshot
  function read(dir,v,load,limit){
    const data=JSON.parse(fs.readFileSync(path.join(dir,v+'-'+load+'.json')))
    assert.equal(data.limit,limit)
    assert.equal(data.scenario,load==='north'?'siege':'peace')
    assert.equal(data.performance.all.cpu.n,limit)
    assert.equal(data.performance.periods.peace.cpu.n,229)
    engine??=data.engine
    snapshot??=data.snapshot
    assert.equal(engine,data.engine)
    assert.equal(snapshot,data.snapshot)
    return data
  }
  const rows=versions.map(version=>{
    const [base,home,crew]=['north','home','crew'].map(k=>read(cpu,version,k,k==='north'?900:259))
    assert.equal(home.code,base.code)
    assert.equal(crew.code,base.code)
    const {peace,warm}=base.performance.periods
    const delta=(a,b)=>+(a-b).toFixed(3)
    const diff=(a,b)=>({cpu:delta(a.cpu.mean,b.cpu.mean),units:delta(a.units.mean,b.units.mean)})
    const {bank,stock,towerFill,towers}=base.frames.find(f=>f.tick===625)
    return {version,code:base.code,defense625:{bank,stock,towerFill,towers},first:base.performance.cold.cpu,
      mean:peace.cpu.mean,units:peace.units.mean,towers:base.summary.towers.length,firstLoss:base.summary.firstTowerLoss,runtime:peace.runtime.mean,intents:peace.intents.mean,
      line:diff(peace,home.performance.periods.peace),crew:diff(crew.performance.periods.peace,peace),
      cpu:warm.cpu,over:warm.over20,refill:warm.refill20,chars:warm.memory.max}
  })
  const orders=['V22.Scale','V22.Bid','V22.Restore'].map(version=>{
    const d=read(freight,version,'freight',900),s=d.summary
    const [tick,cash,cap]=d.offers[0]
    assert.deepEqual([tick,cash,cap],[1,700,800])
    const starts=d.births.filter(b=>b.role==='rc').map(b=>[b.tick,b.cost])
    assert.equal(d.offers.length,900)
    if(version==='V22.Scale')assert.equal(d.code,rows.at(-1).code)
    const age=t=>d.frames.find(f=>f.tick===t).delivered
    return {version,code:d.code,starts,quoted:d.offers.filter(r=>r[8]===800).length,
      paid:starts.reduce((n,[,cost])=>n+cost,0),early:age(259),delivered:s.delivered,
      spawn:s.spawnCost,upgrades:s.upgrades,storage:s.stock}
  })
  return {engine,snapshot,rows,orders}
}
if(require.main===module)console.log(JSON.stringify(report(...process.argv.slice(2)),null,2))
module.exports={report}

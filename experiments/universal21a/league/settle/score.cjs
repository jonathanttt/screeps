'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {variants,code}=require('./run.cjs'),{hash}=require('../four/map.cjs')
function get(mode,limit=4000){
  const {modules,plan}=code(mode),script=hash(modules)
  const file=path.join(__dirname,'scratch',mode+'-'+limit+'-'+script.slice(0,12)+'.json')
  const r=JSON.parse(fs.readFileSync(file))
  assert.equal(r.script,script)
  assert.deepEqual(r.plan,plan)
  assert.equal(r.engine,'4.4.3')
  assert.equal(r.limit,limit)
  assert.equal(r.frames.length,limit/100+1)
  const f=r.frames.at(-1)
  assert.equal(f.tick,limit)
  assert.equal(f.spawn,r.orders.reduce((n,row)=>n+row[3],0))
  assert.equal(f.project,r.orders.reduce((n,row)=>n+(['pioneer','claim'].includes(row[1])?row[3]:0),0))
  for(const [k,frame] of r.frames.entries()){
    assert.equal(frame.tick,k*100||1)
    if(mode==='remote')assert.equal(frame.project+frame.progress+frame.southUp+frame.level,0)
    if(frame.project)assert(r.first.proof<=frame.tick&&r.first.delivery<=r.first.proof)
    if(frame.progress)assert(r.first.claim<r.first.site&&r.first.site<=frame.tick)
  }
  return r
}
function summarize(rows){
  const base=rows[0].frames.at(-1)
  assert.equal(rows[0].plan.mode,'remote')
  return rows.map(r=>{
    const f=r.frames.at(-1)
    // Do not credit uncollected energy. South upgrades and completed
    // construction count as separately recorded output, never as cash.
    const upgradeDelta=f.upgrades+f.southUp-base.upgrades
    return {mode:r.plan.mode,...r.first,progress:f.progress,project:f.project,upgrades:f.upgrades,
      southUp:f.southUp,delivered:f.exported,stock:f.cash,upgradeDelta,stockDelta:f.cash-base.cash,
      southMined:f.south,missed:f.missed}
  })
}
function report(){
  const rows=variants.map(m=>get(m))
  return {rows,table:summarize(rows)}
}
if(require.main===module){
  const result=report()
  fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(result)+'\n')
  console.table(result.table)
}
module.exports={get,summarize,report}

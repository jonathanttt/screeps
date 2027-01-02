'use strict'
// Read the packed four-player programs and only a few scalar fields from
// the original private checkpoints. Never publish the raw database.
const {programs}=require('./probe.cjs'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../../experiments/universal21a/league/diagnostic')
function flags(m){
 const supply=k=>/function forecast\b/.test(m[k])
 const budget=k=>m[k].match(/const useBudget=(true|false)/)?.[1]??'unknown'
 return {modules:Object.keys(m).length,macro:!!m.v22Director,phase:m.main.match(/\}\)\((\d+),"/)?.[1]??'unknown',
   forecastF:supply('supply'),forecastE:supply('he_supply'),budgetF:budget('u18remote'),budgetE:budget('he_u18remote'),
   shift:!!m.shift,pier:!!m.pier}
}
function checkpoints(){
 const data=require(path.join(root,'shift-results.json'))
 return data.map(q=>{
   const {job}=require(path.join(root,'pursuit.cjs')).build(q.index,'Charter')
   const file=path.join(root,'scratch/charter','seat'+q.index,q.slot+'.json')
   const hash=require(path.join(root,'fork-collect.cjs')).hash
   const text=fs.readFileSync(file)
   assert.equal(hash(text),q.digest)
   const env=JSON.parse(text).collections.find(c=>c.name==='env').data[0].data
   const account=Object.entries(env).filter(([k,v])=>k.startsWith('memory:')&&typeof v==='string')
    .map(([,v])=>JSON.parse(v)).find(v=>v.v13eStatus?.room===job.home)
   const s=account.v13eStatus
   assert.equal(s.tick,q.slot)
   return {index:q.index,seed:q.seed,slot:q.slot,room:job.home,phase:account.v21h.phase,
    mode:s.decision.mode,level:s.rcl,distanceCost:s.paths.costs[4],homeQuote:!!s.homeBudget,
    succession:!!s.succession}
 })
}
if(require.main===module){
 const rows=Object.entries(programs()).map(([name,m])=>({name,...flags(m)}))
 console.table(rows)
 if(process.argv.includes('--checkpoints'))console.table(checkpoints())
}
module.exports={flags,checkpoints}

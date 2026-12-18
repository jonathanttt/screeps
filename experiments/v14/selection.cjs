'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {variants}=require('./plan.cjs')
const {spec,replay,logfile,validate}=require('./blind-verify.cjs')
// One global choice. No per-map or per-player cherry-picking.
// Compare success counts first, then capped total elapsed ticks.
function rank(a,b){
  return b.fast-a.fast||a.total-b.total||a.version.localeCompare(b.version)
}
function select(){
  const rows=['seed,side,variant,rcl5,under30000,cappedTicks,worldHash,moduleHash']
  const totals=variants.map(version=>({version,fast:0,total:0}))
  for(const seed of spec.seeds){
    let world
    for(const item of totals){
      const version=item.version
      const data=replay(JSON.parse(fs.readFileSync(logfile(seed,version))))
      const meta=validate(data,seed,version)
      assert.equal(meta.worldHash,world??meta.worldHash)
      world=meta.worldHash
      for(const [i,s] of meta.summary.entries()){
        const capped=s.rcl5??spec.limit
        const pass=Number(capped<spec.successBefore)
        item.fast+=pass;item.total+=capped
        rows.push([seed,i?'SE':'NW',version,s.rcl5,pass,capped,world,meta.moduleHash].join(','))
      }
    }
  }
  totals.sort(rank)
  const csv=rows.join('\n')+'\n'
  return {totals,winner:totals[0].version,csv}
}
if(require.main===module){
  const {winner,totals,csv}=select()
  fs.writeFileSync(path.join(__dirname,'selection.csv'),csv)
  console.log({winner,totals})
}
module.exports={select,rank}

'use strict'
// Share the four manual lab lanes with the two home fleet experiments.
// Only launch after the previous queue has closed. All progress lives in
// the normal fork logs and the canonical result files, not a second queue.
const {file,run,validateProbe}=require('./duel.cjs')
function tasks(){
  const programs=require('./overmind-pair.json')
  return programs.map(p=>{
    validateProbe(require('./overmind-check.json'),p)
    return {key:p.variant+'-'+p.leg,script:'../open/challenge.cjs',args:[p.leg],done:file(p)}
  })
}
module.exports={tasks}
if(require.main===module){
  const arg=process.argv[2]
  if(arg==='race'){
    const net=require('../diagnostic/net-carry.cjs')
    // If the local paired checkpoints exist, reuse released lanes only.
    const fs=require('node:fs'),path=require('node:path')
    const saved=[3,4].every(i=>fs.existsSync(path.join(__dirname,'../diagnostic/scratch/charter','seat'+i,'14000.json')))
    const forks=saved?require('../diagnostic/sentry-run.cjs').tasks():[]
    const early=[3,4].every(i=>fs.existsSync(path.join(__dirname,'../diagnostic/scratch/charter','seat'+i,'8000.json')))
    const builders=early?require('../diagnostic/salvage.cjs').tasks():[]
    // Validate the same guests, but never truncate either preserved interrupted trace.
    tasks()
    const replay=require('./rematch.cjs').tasks()
    require('../diagnostic/fork-queue.cjs').queue([...replay,...net.tasks(),...forks,...builders],4)
      .catch(e=>{console.error(e);process.exitCode=1})
  }else run(+arg,20000,+process.argv[3],'Overmind')
}

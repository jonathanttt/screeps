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
    require('../diagnostic/fork-queue.cjs').queue([...tasks(),...net.tasks()],4)
      .catch(e=>{console.error(e);process.exitCode=1})
  }else run(+arg,20000,+process.argv[3],'Overmind')
}

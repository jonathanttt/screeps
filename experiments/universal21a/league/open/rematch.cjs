'use strict'
const {boundaryPlan,file,summary}=require('./duel.cjs'),{read}=require('../engine/score.cjs')
const plans=require('./overmind-pair.json').map(boundaryPlan)
const tasks=()=>plans.map(p=>({key:p.variant+'-'+p.leg,script:'../open/duel.cjs',args:['boundary',p.leg],done:file(p)}))
function report(){
 const data=plans.map(p=>summary(read(file(p)),p))
 require('node:assert/strict')(data.every(q=>q.valid))
 require('node:fs').writeFileSync(require('node:path').join(__dirname,'boundary-score.json'),JSON.stringify(data,null,2)+'\n')
 return data
}
if(require.main===module){
 const op=process.argv[2]
 if(op==='report')console.log(JSON.stringify(report()))
 else if(['0','1','pair'].includes(op)){
   const jobs=tasks().filter((_,i)=>op==='pair'||+op===i)
   require('../diagnostic/fork-queue.cjs').queue(jobs,jobs.length,+op||0).catch(e=>{console.error(e);process.exitCode=1})
 }else throw Error('use 0, 1, pair or report')
}
module.exports={plans,tasks,report}

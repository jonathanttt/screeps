'use strict'
const path=require('node:path'),runner=require('./sentry-run.cjs'),assert=require('node:assert/strict')
const arms=['Marshal','Hunt']
function file(i,m){
 assert([3,4,7].includes(i)&&[...arms,'Raid','Cover','Original'].includes(m))
 return path.join(__dirname,'scratch/charter/seat'+i,'14000-Arbiter-'+m+'.json')
}
function task(i,m){
 return {key:'Arbiter-'+i+'-'+m,script:'marshal-run.cjs',args:[i,m],done:file(i,m)}
}
if(require.main===module){
 const [op,mode,port]=process.argv.slice(2)
 const p=op==='race'?require('./fork-queue.cjs').queue([4,3].flatMap(i=>arms.map(m=>task(i,m))),4):
  op==='verify'?require('./fork-queue.cjs').queue(['Original','Cover','Raid',...arms].map(m=>task(7,m)).concat(task(3,'Cover')),3):
  runner.run(+op,'Medic',+port,{dest:file(+op,mode),mode,control:mode==='Original'})
 p.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}
module.exports={arms,file,task}

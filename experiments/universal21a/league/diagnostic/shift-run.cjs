'use strict'
const path=require('node:path'),assert=require('node:assert/strict')
const controls=['Last','LastRepeat'],variants=['Shift','ShiftRepeat']
function file(i,mode){
 assert([3,4,7].includes(i)&&[...controls,...variants,'Cadence','CadenceRepeat','Credit','Window'].includes(mode))
 return path.join(__dirname,'scratch/charter/seat'+i,'14000-Shift-'+mode+'.json')
}
const job=(i,m)=>({key:'Shift-'+i+'-'+m,script:'shift-run.cjs',args:[i,m],done:file(i,m)})
if(require.main===module){
 const [op,m,port]=process.argv.slice(2)
 const queue=require('./fork-queue.cjs').queue
 const run=op==='base'?queue(controls.map(k=>job(4,k)),2,0):
   op==='test'?queue(variants.map(k=>job(4,k)),2,2):
   op==='transfer'?queue([3,7].flatMap(i=>['Last','Shift'].map(k=>job(i,k))),4):
   require('./sentry-run.cjs').run(+op,'Medic',+port,{dest:file(+op,m),mode:m,watch:require('./shift-trace.cjs').watch()})
 run.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}
module.exports={file,controls,variants,job}

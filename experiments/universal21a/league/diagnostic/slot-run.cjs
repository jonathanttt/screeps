'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const runner=require('./sentry-run.cjs'),{check,row}=require('./sentry-report.cjs')
const modes=['Cover','Raid']
const dest=mode=>path.join(__dirname,'scratch/charter/seat4/14000-Slot-'+mode+'.json')
function report(){
 const orig=require(runner.file(4,'Medic')),leader=require('./sentry-results.json').find(q=>q.index===4).leaderSeat
 const list=modes.map(mode=>{
   const data=require(dest(mode)),audit=require('./medic-'+mode+'.json')
   check(orig,data)
   assert.equal(data.code,audit.code)
   assert.equal(data.digest,audit.digest)
   return {...row(data,leader),mode}
 })
 return {digest:orig.digest,leader:orig.players[leader],baseline:row(orig,leader),list}
}
if(require.main===module){
 const arg=process.argv[2]
 if(arg==='report'){
   const data=report()
   fs.writeFileSync(path.join(__dirname,'slot-results.json'),JSON.stringify(data,null,2)+'\n')
   console.log(data.list.map(o=>[o.mode,o.paid,o.firstMedic,o.medics,o.them.remote,o.us.net,o.margin]))
 }else if(arg==='race'){
   const tasks=modes.map(mode=>({key:'Slot-'+mode,script:'slot-run.cjs',args:[mode],done:dest(mode)}))
   require('./fork-queue.cjs').queue(tasks,2,0).catch(e=>{console.error(e);process.exitCode=1})
 }else{
   assert(modes.includes(arg))
   runner.run(4,'Medic',+process.argv[3],{mode:arg,dest:dest(arg)}).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
 }
}
module.exports={report}

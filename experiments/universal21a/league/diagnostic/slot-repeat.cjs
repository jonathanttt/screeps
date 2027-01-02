'use strict'
// Selection came from seat 4. Repeat the winning arm and its exact control
// there, then make the same comparison once on the other stored map.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const runner=require('./sentry-run.cjs'),{check,row}=require('./sentry-report.cjs')
const arms=['Original','Raid']
function file(i,m){
 assert([3,4].includes(i)&&arms.includes(m))
 return path.join(__dirname,'scratch/charter/seat'+i,'14000-Retest-'+m+'.json')
}
function report(){
 const refs=require('./sentry-results.json'),trial=require('./slot-results.json')
 return refs.map(ref=>{
   const i=ref.index,base=require(runner.file(i,'Medic'))
   const list=arms.map(mode=>{
     const q=require(file(i,mode))
     check(base,q)
     const {r,job}=require('./pursuit.cjs').build(i,'Charter')
     const m=require('./sentry.cjs').patch(r.modules[job.seat],'Medic')
     assert.equal(q.code,require('../four/map.cjs').hash(require('./spawn-slot.cjs').patch(m,mode)))
     if(i===4)assert.equal(q.code,(mode==='Original'?trial.baseline:trial.list[1]).code)
     return {mode,...row(q,ref.leaderSeat)}
   })
   return {index:i,digest:base.digest,leader:ref.leader,list}
 })
}
if(require.main===module){
 const [op,mode,port]=process.argv.slice(2)
 if(op==='report'){
   const rows=report()
   fs.writeFileSync(path.join(__dirname,'slot-repeat.json'),JSON.stringify(rows,null,2)+'\n')
   for(const r of rows)console.log(r.index,r.list.map(a=>[a.mode,a.medics,a.us.net,a.them.delivered,a.us.upgrades,a.margin]))
 }else if(op==='race'){
   const jobs=[4,3].flatMap(i=>arms.map(m=>({key:'Retest-'+i+'-'+m,script:'slot-repeat.cjs',args:[i,m],done:file(i,m)})))
   require('./fork-queue.cjs').queue(jobs,4).catch(e=>{console.error(e);process.exitCode=1})
 }else runner.run(+op,'Medic',+port,mode==='Original'?{dest:file(+op,mode),mode,control:true}:{dest:file(+op,mode),mode})
   .then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}
module.exports={report}

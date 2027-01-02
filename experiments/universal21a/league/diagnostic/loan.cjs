'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
function patch(old){
 const m={...old,loan:fs.readFileSync(require.resolve('./loan-policy.js'),'utf8').replaceAll('\r\n','\n')}
 for(const k of ['u18adaptive','he_u18adaptive']){
   const key='    for (const u of workers) {'
   assert.equal(m[k].split(key).length,2)
   m[k]=m[k].replace(key,"    const loaned=require('loan').assign(sp,workers,local,war,piles)\n"+key+'\n      if(u===loaned)continue')
   new Function('module','require',m[k])
 }
 return m
}
const file=arm=>path.join(__dirname,'scratch/charter/seat4/8000-Loan-'+arm+'.json')
function tasks(){
 return ['First','Second'].map(arm=>({key:'Loan-'+arm,script:'loan.cjs',args:[arm],done:file(arm)}))
}
function report(){
 const ref=require(require('./salvage.cjs').file(4,'Base'))
 const {r,job}=require('./pursuit.cjs').build(4,'Charter')
 const code=require('../four/map.cjs').hash(patch(r.modules[job.seat]))
 const list=tasks().map(j=>{
   const g=require(j.done)
   for(const k of ['seat','engine','seed','slot','endTime','digest','horizon','index'])assert.equal(g[k],ref[k])
   assert.equal(g.code,code)
   assert.deepEqual(g.frames[0],ref.frames[0])
   const stats=g.frames.at(-1).stats[g.seat]
   const growth=stats.upgrades+stats.assets-ref.frames[0].stats[g.seat].assets
   return {arm:g.arm,ticks:g.loan||0,builder:g.builder,extensions:g.extensions,stats,growth,decay:g.decay}
 })
 return {index:4,slot:ref.slot,digest:ref.digest,code,list}
}
if(require.main===module){
 const [a,p]=process.argv.slice(2)
 if(a==='report'){
   const data=report()
   fs.writeFileSync(path.join(__dirname,'loan-results.json'),JSON.stringify(data,null,2)+'\n')
   console.log(data.list)
 }else{
   assert(['First','Second'].includes(a))
   require('./salvage.cjs').run(4,a,+p,{patch,dest:file(a)}).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
 }
}
module.exports={tasks,patch,report}

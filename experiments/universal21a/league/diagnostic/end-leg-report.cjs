'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {file}=require('./end-leg.cjs')
const {read}=require('./marshal-report.cjs')
const {check,row}=require('./sentry-report.cjs')
const {hash}=require('../four/map.cjs')
function report(i=4){
 const parent=read(i,'Hunt')
 const {job,r}=require('./pursuit.cjs').build(i,'Charter')
 const m=require('./sentry.cjs').patch(r.modules[job.seat],'Medic')
 const leader=require('./sentry-results.json').find(g=>g.index===i).leaderSeat
 const list=['Hunt','Finish','Last','LastRepeat'].map(mode=>{
   const data=require(file(i,mode))
   check(parent,data)
   assert.equal(data.code,hash(require('./spawn-slot.cjs').patch(m,mode)))
   if(mode==='Hunt')assert.equal(data.code,parent.code)
   const a=row(data,leader)
   const {dry,work,groundStart,groundEnd,requests}=data.leg
   assert(work>0&&dry>=0&&dry<=work)
   assert(groundStart>=0&&groundEnd>=0)
   if(!mode.startsWith('Last'))assert(!requests)
   else assert(requests?.c||requests?.rc)
   if(requests)assert(requests.first>data.slot&&requests.first<=data.slot+data.horizon)
   return {mode,code:a.code,margin:a.margin,net:a.us.net,delivered:a.us.delivered,
    otherNet:a.them.net,otherUpgrades:a.them.upgrades,upgrades:a.us.upgrades,...data.leg}
 })
 assert(list.every(a=>a.groundStart===list[0].groundStart))
 assert.equal(list[2].code,list[3].code)
 assert.notEqual(list[2].code,list[1].code)
 // The original observer wrongly required per-part hit points. Preserve
 // outcomes, but intentionally omit the invalid WORK denominator.
 const earlier=list.slice(0,2).map(a=>{
   const data=require(path.join(__dirname,'scratch','charter','seat'+i,'14000-Leg-'+a.mode+'.json'))
   check(parent,data)
   assert.equal(data.code,a.code)
   const b=row(data,leader)
   return {mode:a.mode,margin:b.margin,net:b.us.net,upgrades:b.us.upgrades,delivered:b.us.delivered,
     turned:data.leg.turned,received:data.leg.received}
 })
 return {index:i,seed:parent.seed,digest:parent.digest,leader:parent.players[leader],list,earlier}
}
if(require.main===module){
 const result=report()
 fs.writeFileSync(path.join(__dirname,'end-leg-results.json'),JSON.stringify(result,null,2)+'\n')
 console.log(result.list,result.earlier)
}
module.exports={report}

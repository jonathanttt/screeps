'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {modes,file}=require('./pier-run.cjs'),{hash}=require('../four/map.cjs')
function report(){
 const index=4,{r,job}=require('./pursuit.cjs').build(index,'Charter')
 const previous=require(require('./shift-run.cjs').file(index,'Shift'))
 const m=require('./sentry.cjs').patch(r.modules[job.seat],'Medic')
 const leader=require('./sentry-results.json').find(q=>q.index===index).leaderSeat
 const {check,row}=require('./sentry-report.cjs')
 const list=modes.map(mode=>{
   const g=require(file(mode)),site=g.leg.site
   check(previous,g)
   assert.equal(g.code,hash(require('./spawn-slot.cjs').patch(m,mode)))
   if(mode.startsWith('Shift'))assert.equal(g.code,previous.code)
   assert(site.end>=site.start&&site.end<=site.total)
   assert.equal(site.sent,site.request?.sent||0)
   assert.equal(site.transfers,site.request?.visits||0)
   assert.equal(site.finished!=null,site.end===site.total)
   const a=row(g,leader)
   return {mode,code:g.code,...site,upgrades:a.us.upgrades,delivered:a.us.delivered,net:a.us.net,margin:a.margin}
 })
 assert.equal(list[1].code,list[3].code)
 assert(list.every(s=>s.start===list[0].start&&s.x===list[0].x&&s.y===list[0].y&&s.room===list[0].room))
 return {index,digest:previous.digest,list}
}
if(require.main===module){
 const data=report()
 fs.writeFileSync(path.join(__dirname,'pier-results.json'),JSON.stringify(data,null,2)+'\n')
 for(const q of data.list)console.log(q.mode,q.end,q.sent,q.upgrades,q.net,q.margin)
}
module.exports={report}

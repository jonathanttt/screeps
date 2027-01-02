'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {arms,slot,horizon,file,patch}=require('./salvage.cjs'),{hash}=require('../four/map.cjs')
function report(index){
 const {r,job}=require('./pursuit.cjs').build(index,'Charter')
 const {seed,seat}=job
 const runs=arms.map(arm=>require(file(index,arm)))
 const start=runs[0],list=[]
 const d=require('../engine/score.cjs').read(require('./pursuit.cjs').file(job.id))
 const base=d.frames[slot/50]
 for(const [i,q] of runs.entries()){
   assert.deepEqual([q.slot,q.horizon,q.seed,q.index,q.seat,q.arm,q.endTime,q.engine],[slot,horizon,seed,index,seat,arms[i],slot+horizon+1,'4.4.3'])
   assert.equal(q.code,hash(patch(r.modules[seat],q.arm)))
   assert.equal(q.digest,start.digest)
   assert.deepEqual(q.frames[0],start.frames[0])
   assert.deepEqual(q.frames.map(f=>f.t),[0,250,500,750,1000,1250,1500])
   assert.deepEqual(q.extensions[0],{t:0,ext:base.ledger[seat].extensionValue/3000})
   if(i<2)assert.equal(q.dispatch,0)
   assert(q.qty<=q.received*150&&q.received<=q.attempt&&q.attempt<=q.dispatch&&q.dispatch<=q.builder)
   const last=q.frames.at(-1).stats[seat],initial=q.frames[0].stats[seat]
   const l=base.ledger[seat]
   assert.equal(initial.assets,l.liquid+(l.creepValue+l.spawningValue)/2)
   assert.equal(last.net,last.local+last.delivered-last.spawn-last.other)
   const growth=last.upgrades+last.assets-initial.assets
   const {arm,code,first,qty,builder,loaded,dispatch,attempt,received,decay,extensions}=q
   list.push({arm,code,first,qty,builder,loaded,dispatch,attempt,received,decay,extensions,stats:last,growth})
 }
 return {index,seed,seat,slot,horizon,digest:start.digest,list}
}
if(require.main===module){
 const rows=[3,4].map(report)
 fs.writeFileSync(path.join(__dirname,'salvage-results.json'),JSON.stringify(rows,null,2)+'\n')
 for(const q of rows)console.table(q.list.map(a=>[q.index,a.arm,a.first,a.qty,a.decay,a.extensions.at(-1).ext,a.stats.net,a.stats.upgrades,a.growth]))
}
module.exports={report}

'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {check,occupancy}=require('./site-report.cjs')
test('second mine occupancy counts samples, not miners or travel through another room',()=>{
 const valid=[0,2,31,29,'m']
 const frames=[[1,valid],[50,[1,2,31,29,'m'],[0,3,31,29,'m'],[0,2,32,29,'m'],[0,2,31,29,'c']],
   [100,valid,[0,2,31,30,'m']],[150,valid]].map(([tick,...creeps])=>({tick,creeps}))
 assert.deepEqual(occupancy(frames,0,2,[30,30],100),{occupied:1,samples:2,first:100})
 assert.deepEqual(occupancy(frames,0,2,[30,30],50),{occupied:0,samples:1,first:null})
})
function fixture(v){
 const a=require('./pursuit-Dry-lock.json').find(j=>j.index===3),j=require('./pursuit-'+v+'-lock.json')[0]
 const make=(x,spawn)=>({recorded:20000,engine:'4.4.3',players:x.hashes.map((hash,i)=>
   ({hash,room:i,version:i===x.seat?x.variant:'enemy',spawn:i===x.seat?spawn:[20,20]}))})
 const d=make(a,j.site.original.pos),b=make(j,j.site.best.pos)
 b.berth={placement:j.site,count:6,shared:60,all:120,
   checkpoints:[500,1000,5000,10000,15000,20000].map((tick,i)=>({tick,count:i+1,shared:10*(i+1),all:20*(i+1)}))}
 return [a,j,d,b]
}
test('control relocates Spawn with unchanged source, direct transfers require the second policy',()=>{
 for(const v of ['Berth','Tap'])check(...fixture(v))
 const x=fixture('Berth')
 x[3].players[x[1].roles[0]].spawn=[19,20]
 assert.throws(()=>check(...x))
})
test('reject incomplete play, decreasing transfer counters and fixture drift',()=>{
 for(const edit of [b=>b.recorded--,b=>b.berth.checkpoints[2].shared=1,b=>b.berth.all++,
     b=>b.berth.checkpoints[0].shared=21,b=>b.players[0].hash='other',b=>b.coords=[[1,1]]]){
   const x=fixture('Tap')
   edit(x[3])
   assert.throws(()=>check(...x))
 }
})

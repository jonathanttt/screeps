'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {dispatch,sample}=require('./wing-policy')
const {plan,roster,summarize,costs}=require('./wing.cjs')
function scenario(){
 const s={history:[],rest:{},audit:{sent:0,arrived:0,returned:0,wait:0}}
 const rooms={A:{back:2000},B:{back:900,last:410,source:{cost:42}}}
 const book={A:{risk:0},B:{risk:600,seen:600,enemy:2}}
 const visible={B:{clients:[{}]}}
 const force=['A','C','D'].map(name=>({name,room:{name},memory:{target:name},ticksToLive:900,
   hits:1000,hitsMax:1000,getActiveBodyparts:k=>k==='ranged_attack'?2:1}))
 const run=(now,pivot,danger)=>dispatch(s,rooms,book,['A','B'],visible,force,pivot,danger,now)
 sample(s,rooms,0)
 rooms.A.back+=3500
 return {s,rooms,book,visible,force,run}
}
test('keep primary protection and only count deliveries strictly after arrival',()=>{
 const {run,s,rooms,force,book}=scenario()
 assert.equal(run(400),undefined)
 const request=run(600)
 assert.equal(request.dest,'B')
 assert.equal(s.primary,'A')
 assert.equal(request.unit,force[1])
 assert.equal(request.unit.memory.target,'C')
 rooms.B.back+=100
 run(620)
 request.unit.room.name='B'
 book.B.seen=640
 run(640)
 assert.equal(s.audit.arrived,1)
 assert.equal(s.audit.returned,0)
 rooms.B.back+=80
 run(650)
 assert.equal(s.audit.returned,1)
 run(660)
 assert.equal(s.audit.returned,1)
 assert.equal(s.audit.wait,10)
 assert.equal(s.last.reason,'clear')
})
test('obey recall, protected routes, fighter availability and risk',()=>{
 for(const alter of [
  x=>x.rooms.B.foreign=true,x=>x.rooms.B.brake=700,x=>x.rooms.B.until=800,
  x=>x.rooms.B.last=599,x=>x.book.B.enemy=3,x=>x.book.B.seen=300,
  x=>x.visible.B.clients=[],x=>x.force.pop(),x=>x.rooms.A.back=4010,
  x=>x.force[2].memory.target=x.force[1].memory.target='A'
 ]){
  const x=scenario();alter(x);assert.equal(x.run(600),undefined)
 }
 for(const args of [['B',false],[null,true]]){
   const x=scenario()
   assert(x.run(600))
   assert.equal(x.run(601,...args),undefined)
   assert.equal(x.s.audit.recall,1)
 }
})
test('recent receipts forget an old monopoly and the window stays bounded',()=>{
 const {s,rooms}=scenario()
 for(let t=25;t<=1200;t+=25){
   if(t>600)rooms.B.back+=200
   sample(s,rooms,t)
 }
 assert.equal(s.history.length,25)
 assert.equal(s.primary,'B')
 assert.deepEqual(s.delta,{A:0,B:4800})
})
test('non-primary room subtotal uses only final period increments',()=>{
 const frames=Array(101)
 frames[0]={scores:[{remoteHarvest:4500,rooms:{A:4500}}]}
 frames[100]={scores:[{remoteHarvest:6000,rooms:{A:4600,B:1100,C:300}}]}
 assert.deepEqual(costs({frames},0),{best:1100,rest:400})
})
test('exact league leaders and Civil, repeat requires both maps, contact and healthy floors',()=>{
 const jobs=plan()
 assert.deepEqual(jobs,require('./wing-lock.json'))
 const {Civil,Wing}=roster()
 for(const [key,code]of Object.entries(Civil.m))if(key!=='block')assert.equal(Wing.m[key],code)
 new Function(Wing.m.block)
 new Function(Wing.m.wing)
 const rows=jobs.flatMap(j=>j.versions.map((version,i)=>({version,seed:j.seed,rotation:j.rotation,seat:j.roles[i],
  growth:i===3?150:100,tail:i===3?15:10,survival:-1200,best:3000,rest:1500,delivered:5000})))
 assert.deepEqual(summarize(rows).repeat,[])
 for(const r of rows)if(r.version==='Wing')r.wingAudit={sent:1,arrived:1,returned:1,wait:50}
 assert.deepEqual(summarize(rows).byTwenty,['Wing'])
 rows.at(-1).tail=9
 assert.deepEqual(summarize(rows).repeat,[])
})

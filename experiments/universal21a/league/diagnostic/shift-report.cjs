'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {slot,horizon}=require('./sentry-run.cjs'),{check,row}=require('./sentry-report.cjs')
const {file,controls,variants}=require('./shift-run.cjs')
const {hash}=require('../four/map.cjs')
const sum=(a,key)=>a.reduce((n,r)=>n+(r[key]||0),0)
function digest(g){
 const {work,dry,cohort,frames,trucks,wait,births,assignments,decision}=g.leg
 const staff=Object.entries(cohort).map(([name,c])=>({name,...c})),cars=Object.values(trucks)
 assert.equal(sum(staff,'inside'),work)
 assert.equal(sum(staff,'dry'),dry)
 assert.equal(frames.length,horizon/50+1)
 assert.equal(sum(births,'cost'),g.frames.at(-1).stats[g.seat].spawn)
 assert.equal(new Set(births.map(b=>b.t)).size,births.length)
 const hired=births.filter(q=>q.shift)
 for(const q of hired){
   assert.equal(q.role,'u')
   assert.equal(cohort[q.name]?.first,q.t)
   const a=assignments.find(a=>a.t===q.t)
   assert.equal(a?.shift?.price,q.cost)
 }
 const trips=cars.flatMap(q=>q.journeys)
 const soon=staff.filter(r=>r.first===0&&r.due<=horizon).map(r=>r.due).sort((a,b)=>a-b)
 const block={home:0,army:0,remote:0,upgrade:0,bid:0,other:0}
 for(const [key,n] of Object.entries(wait)){
   const role=key.split('-')[1]
   const group=key.startsWith('bid-')?'bid':['m','c','b'].includes(role)?'home':['rm','rc','rv','scout'].includes(role)?'remote':
     ['u','w'].includes(role)?'upgrade':['intercept','recon'].includes(role)?'army':'other'
   block[group]+=n
 }
 return {work,dry,walking:sum(staff,'outside'),effective:work-dry,staff,
   hired:hired.map(o=>o.t),first:decision?.first?decision.first-slot:null,quotes:decision?.bids||0,soon,
   wait,block,short:Object.values(wait).reduce((a,b)=>a+b,0),
   cars:{near:sum(cars,'near'),idle:sum(cars,'idle'),received:sum(cars,'gained'),
     directly:sum(cars,'toSeat'),travel:trips.length?Math.round(trips.reduce((a,b)=>a+b,0)/trips.length):null,
     trips:trips.length,stock:frames.at(-1).stored},
   chart:frames.map(f=>[f.t,f.seated,f.walking,f.forming,f.stored])}
}
function report(index,modes=index===4?[...controls,...variants]:['Last','Shift']){
 const pursuit=require('./pursuit.cjs'),{job,r}=pursuit.build(index,'Charter')
 const original=require('./marshal-report.cjs').read(index,'Original')
 const d=require('../engine/score.cjs').read(pursuit.file(job.id))
 const start=original.players.map((_,i)=>require('./reach-report.cjs').sample(d,i,slot).score)
 const best=scores=>job.roles.slice(0,3).sort((a,b)=>scores[b]-scores[a])[0]
 const leader=best(start),us=job.seat,m=require('./sentry.cjs').patch(r.modules[us],'Medic')
 assert.equal(original.seat,us)
 assert.equal(original.seed,job.seed)
 const list=modes.map(mode=>{
   const g=require(file(index,mode))
   check(original,g)
   assert.equal(g.code,hash(require('./spawn-slot.cjs').patch(m,mode)))
   const a=row(g,leader),end=start.map((v,i)=>v+row(g,i).them.growth),top=best(end)
   assert.equal(a.margin,end[us]-end[leader]-(start[us]-start[leader]))
   const stats=digest(g)
   if(!/^(Shift|Cadence|Credit|Window)/.test(mode))assert(!stats.hired.length&&!stats.quotes)
   return {mode,code:g.code,...stats,net:a.us.net,remote:a.us.delivered,upgrades:a.us.upgrades,
     shortfall:stats.effective-a.us.upgrades,spawn:a.us.spawn,army:a.us.army,them:a.them.upgrades,
     theirNet:a.them.net,margin:a.margin,top:g.players[top],gap:end[us]-end[top],score:end[us],rivalScore:end[top]}
 })
 if(list.length===4){
   assert.equal(list[0].code,list[1].code)
   assert.equal(list[2].code,list[3].code)
 }
 return {index,slot,horizon,seed:job.seed,digest:original.digest,leader:original.players[leader],initial:start[us]-start[leader],list}
}
if(require.main===module){
 const rows=(process.argv[2]?[+process.argv[2]]:[3,4,7]).map(i=>report(i))
 for(const r of rows)console.table(r.list.map(o=>[r.index,o.mode,o.quotes,o.hired.join(','),o.work,o.dry,o.walking,o.upgrades,o.net,o.margin,o.gap]))
 if(!process.argv[2])fs.writeFileSync(path.join(__dirname,'shift-results.json'),JSON.stringify(rows,null,2)+'\n')
}
module.exports={report,digest}

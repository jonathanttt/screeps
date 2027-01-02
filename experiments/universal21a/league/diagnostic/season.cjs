'use strict'
// Counterbalance all 4 seats. Do not mix in any loss-only retry or short branch.
// A replay moved to another game cannot change the original opponent's score.
// These comparisons diagnose the scale of the gap, not a counterfactual win.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {file}=require('./pursuit.cjs'),{validate}=require('../four/publish.cjs')
const {read}=require('../engine/score.cjs'),{sample}=require('./reach-report.cjs')
const variants=['Long','Greed','Clear'],times=[4000,8000,14000,20000]
// Retrospective geography only. Never pass a rival's starting room to a bot.
function neighbors(r){
 const x=r%4,y=Math.floor(r/4)
 return [x?r-1:null,x<3?r+1:null,y?r-4:null,y<3?r+4:null].filter(i=>i!==null)
}
function access(d,i){
 const home=d.players[i].room
 const nearby=neighbors(home).filter(x=>!d.players.some(p=>p.room===x))
 const privateEdge=nearby.filter(x=>neighbors(x).filter(y=>d.players.some(p=>p.room===y)).length===1)
 const counts={exclusive:0,shared:0,far:0}
 // One sample per non-starting room with both miner and truck, even if several
 // pairs are present. Presence is not evidence of a delivery or a live source.
 for(const f of d.frames.slice(1)){
   const own=f.creeps.filter(c=>c[0]===i)
   const staffed=new Set(own.filter(c=>c[4]==='rm'&&!d.players.some(p=>p.room===c[1])&&
     own.some(u=>u[1]===c[1]&&u[4]==='rc')).map(c=>c[1]))
   for(const r of staffed)counts[privateEdge.includes(r)?'exclusive':nearby.includes(r)?'shared':'far']++
 }
 return {exclusive:privateEdge.map(r=>d.rooms[r]),shared:nearby.filter(r=>!privateEdge.includes(r)).map(r=>d.rooms[r]),counts}
}
function opening(d,i){
 const f=d.frames[80]
 const s=sample(d,i,4000)
 const {orders,credits}=d.pursuit
 const paid=orders.filter(o=>o.tick<=4000&&['rm','rc','rv'].includes(o.role))
 const order=paid.find(o=>o.role==='rm')
 assert(order&&order.line)
 const rows=credits.filter(x=>x[0]<=4000&&x[1]===order.line)
 const first=rows[0]?.[0]||null
 const same=paid.filter(o=>o.line===order.line)
 let spent=0,back=0,repaid=null
 const ledger=[...same.map(o=>[o.tick,-o.cost]),...rows.map(x=>[x[0],x[2]])].sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 for(const [t,x] of ledger){
   if(x<0)spent-=x
   else back+=x
   if(spent&&back>=spent)repaid??=t
 }
 const mined=f.scores[i].rooms||{}
 return {firstMiner:order.tick,room:order.target,car:same.find(o=>o.role==='rc')?.tick??null,
   first,repaid,spent,back,allPaid:sum(paid,'cost'),mined,sources:s.mined,delivered:s.delivered,net:s.net,
   military:s.military,upgrades:s.upgrades,score:s.score,lost:s.lost}
}
function match(j){
 const d=read(file(j.id))
 validate(j,d,true)
 assert.equal(d.limit,20000)
 assert.equal(d.frames.length,401)
 assert.deepEqual(d.players.map(p=>p.hash),j.hashes)
 const rows=d.players.map((p,i)=>{
   const at=times.map(t=>sample(d,i,t))
   const {score,local,delivered,mined,spawn,net,military,lost,upgrades}=at.at(-1)
   return {seat:j.index,version:p.version,home:d.rooms[p.room],spawnPos:p.spawn,access:access(d,i),score,net,upgrades,local,delivered,mined,spawn,military,lost,curve:at.map(x=>x.score)}
 })
 for(const r of rows){
   const top=rows.filter(o=>o!==r).sort((a,b)=>b.score-a.score)[0]
   assert(top.score>0)
   r.rival=top.version
   r.target=top.score
   r.gap=r.score-top.score
   r.delta20=r.score*5-top.score*6
 }
 return {seed:j.seed,terrain:j.terrain,index:j.index,opening:opening(d,j.seat),rows}
}
function sum(a,k){return a.reduce((n,x)=>n+x[k],0)}
function totals(a){
 return {games:a.length,wins:a.filter(x=>x.gap>0).length,lead20:a.filter(x=>x.delta20>=0).length,
   score:sum(a,'score')/a.length,net:sum(a,'net')/a.length,delivered:sum(a,'delivered')/a.length,
   worst:Math.round(1000*Math.min(...a.map(x=>x.gap/x.target)))/10}
}
function summarize(matches){
 const seasons=[]
 for(const v of variants){
   const season=matches.filter(m=>m.rows.some(x=>x.version===v))
   assert.equal(season.length,8)
   for(const name of [v,'Dividend','Pace','Harbor']){
     const rows=season.flatMap(m=>m.rows.filter(x=>x.version===name))
     assert.equal(new Set(season.map(m=>m.seed+'/'+m.rows.find(x=>x.version===name).home)).size,8)
     seasons.push({season:v,name,...totals(rows)})
   }
 }
 const origins=[]
 for(let index=0;index<8;index++){
   const rounds=matches.filter(x=>x.index===index)
   assert.equal(rounds.length,3)
   const {seed,terrain}=rounds[0]
   const home=rounds[0].rows.find(o=>variants.includes(o.version)).home
   const pool=matches.filter(x=>x.seed===seed).flatMap(m=>{
     assert.equal(m.terrain,terrain)
     return m.rows.filter(o=>o.home===home)
   })
   assert.equal(pool.length,12)
   assert.equal(new Set(pool.map(o=>o.spawnPos.join(','))).size,1)
   const best=pool.slice().sort((a,b)=>b.score-a.score)[0]
   const floor=Math.min(...rounds.map(m=>m.rows.find(o=>variants.includes(o.version)).target))
   const strongest=rounds.map(m=>m.rows.find(o=>variants.includes(o.version))).sort((a,b)=>b.gap-a.gap)[0]
   for(const x of pool)for(const k of ['exclusive','shared'])assert.deepEqual(x.access[k],pool[0].access[k])
   const avg=f=>Math.round(pool.reduce((a,r)=>a+f(r),0)/pool.length)
   const stats=Object.fromEntries(['score','net','local','military','lost','upgrades','delivered','mined'].map(k=>[k,avg(x=>x[k])]))
   const coverage=Object.fromEntries(['exclusive','shared','far'].map(k=>[k,avg(x=>x.access.counts[k])]))
   origins.push({index,seed,home,stats,coverage,wins:pool.filter(row=>row.gap>0).length,exclusive:pool[0].access.exclusive,shared:pool[0].access.shared,
     curve:times.map((_,t)=>avg(x=>x.curve[t])),highest:best.version,score:best.score,lowestRival:floor,
     observed20:best.score*5>=floor*6,observedWin:best.score>floor,bestActual:strongest.version,
     gap:strongest.gap,need20:Math.ceil(1.2*floor-best.score)})
 }
 return {times,seasons,origins,matches}
}
function run(){return summarize(variants.flatMap(v=>require('./pursuit-'+v+'-lock.json').map(match)))}
if(require.main===module){
 const r=run()
 fs.writeFileSync(path.join(__dirname,'season-results.json'),JSON.stringify(r)+'\n')
 for(const s of r.seasons)console.log(s.season,s.name,s.wins,s.lead20,Math.round(s.score),Math.round(s.net),s.worst)
 for(const h of r.origins)console.log(h.index,h.home,h.highest,h.score,h.lowestRival,h.need20,h.bestActual,h.gap)
}
module.exports={run,match,summarize,totals}

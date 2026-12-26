'use strict'
// Keep the seat, opponents, time horizon and economic weights of V21.J.
const {read,plateau}=require('./pack.cjs')
const {seat,compare}=require('../j/report.cjs')
const diff=(a,b)=>Object.fromEntries(Object.keys(a).map(key=>[key,a[key]-b[key]]))
// Use single-tick switch events where available. Sampled transitions
// additionally include holds and forced exits with no available target.
function routeTrace(run){
 const seats=run.players.findIndex(p=>p.version==='V21.A')
 const transitions=[]
 for(const f of run.frames){
   const room=f.choice?.target||null
   if(transitions.length&&room===transitions.at(-1).room)continue
   transitions.push({t:f.tick,room,reason:f.choice?.reason,returned:f.scores[seats].returned})
 }
 return {switchEvents:(run.events||[]).filter(e=>e.reason==='redirect').map(e=>[e.tick,e.target]),transitions}
}
function divergence(k,j){
 const changes={}
 const slot=k.players.findIndex(p=>p.version==='V21.A')
 for(let x=0;x<k.frames.length;x++){
   const a=k.frames[x],b=j.frames[x]
   if(a.choice?.target!==b.choice?.target)changes.target??=[a.tick,a.choice?.target,b.choice?.target]
   for(const m of ['returned','upgrades','harvest']){
     if(a.scores[slot][m]!==b.scores[slot][m])changes[m]??=a.tick
   }
   if(a.cost[slot].spawn!==b.cost[slot].spawn)changes.spawn??=a.tick
 }
 return changes
}
function overview(k,j,i4){
 const q=compare(k,i4)
 const i=k.players.findIndex(p=>p.version==='V21.A')
 const switches=r=>r.players[i].stats.switches
 const metrics=k.policy.k
 const escorts=k.orders.filter(o=>o.tag==='escort').map(o=>{
    const estimate=metrics.orders.find(p=>p.tick===o.tick)
    const first=k.frames.find(f=>f.tick>=o.tick)
    const last=k.frames.find(f=>f.tick>=first.tick+1200)||k.frames.at(-1)
    const volume=r=>seat(r,'V21.A',last.tick).returned-seat(r,'V21.A',first.tick).returned
    // Whole-colony net returns in matched windows, not attributed rescues.
    return {tick:o.tick,room:o.target,cost:o.cost,paused:estimate.paused,odds:estimate.success,
      expected:estimate.reopenGain,start:first.tick,end:last.tick,K:volume(k),J:volume(j),I4:volume(i4)}
 })
 const {me,v10,war,delta,timeline,sensitivity,early,seed}=q
 return {seed,me,v10,war,vsI4:delta,vsJ:diff(me,seat(j)),
   timeline:timeline.map(x=>({...x,vsJ:seat(k,'V21.A',x.t).score-seat(j,'V21.A',x.t).score})),
   gap:{K:plateau(k),J:plateau(j),I4:plateau(i4)},early,sensitivity,escorts,
   changes:divergence(k,j),routes:{K:routeTrace(k),J:routeTrace(j)},switches:{K:switches(k),J:switches(j),I4:switches(i4)},defer:metrics.reroute.defer||0,
   renewalObservations:metrics.renewQuotes,nonPositive:metrics.renewRejected}
}
function report(){
 const maps=[0,1,2].map(i=>overview(read('K',i),read('J',i),read('I4',i)))
 const sums=keys=>Object.fromEntries(keys.map(k=>[k,Object.fromEntries(Object.keys(maps[0][k]).map(metric=>[metric,maps.reduce((n,x)=>n+x[k][metric],0)]))]))
 return {maps,totals:sums(['me','v10','war','vsI4','vsJ','switches'])}
}
if(require.main===module)console.log(JSON.stringify(report(),null,2))
module.exports={report,overview}

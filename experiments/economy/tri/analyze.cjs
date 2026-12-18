'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const [id]=process.argv.slice(2)
assert(/^[a-z0-9_-]+$/.test(id))
const root=path.join(__dirname,'runs',id)
const ready=fs.existsSync(path.join(root,'result.json'))
const summary=JSON.parse(fs.readFileSync(path.join(root,ready?'result.json':'progress.json'),'utf8'))
const frames=fs.readFileSync(path.join(root,'frames.ndjson'),'utf8').split('\n').slice(0,summary.frameCount).map(JSON.parse)
assert.equal(frames.at(-1).tick,summary.end)
const at=t=>frames.find(f=>f.tick===t)
const fields=['harvested','remoteHarvest','returned','spent','upgrades','reserveTicks']
const n=summary.rooms.map((_,j)=>j).filter(j=>!summary.players.some(p=>p.room===j))
const teams=summary.players.map(p=>({0:'西北',2:'東北',6:'西南',8:'東南'})[p.room])
const last=at(Math.min(50000,summary.end))
const intervals=frames.filter(f=>f.tick%500===0||f.tick===summary.end)
const rows=[['start_exclusive','end_inclusive','player','policy','rcl','rcl5_tick','crew','outside','observed_rooms','active_rooms','excluded_ticks','excluded_ticks_to_date',...fields.map(k=>k+'_delta'),...n.map(j=>'energy_'+summary.rooms[j]),...fields.map(k=>k+'_total')]]
function diff(a,b,i,k){return b.scores[i][k]-(a?.scores[i][k]||0)}
let prev
for(const f of intervals){
 const excludedAt=t=>(summary.gaps||[]).reduce((z,g)=>z+Math.max(0,Math.min(t,g.to)-g.from+1),0)
 for(const [i,p] of summary.players.entries()){
   const s=f.scores[i]
   const byRoom=n.map(j=>s.byRoom[j]-(prev?.scores[i].byRoom[j]||0))
   assert.equal(byRoom.reduce((a,b)=>a+b,0),diff(prev,f,i,'remoteHarvest'))
   const tick=p.milestones.rcl5
   rows.push([prev?.tick||0,f.tick,p.name,p.policy,s.rcl,tick<=f.tick?tick:'',s.alive,s.outside,s.seen,s.targets.map(j=>summary.rooms[j]).join('|'),excludedAt(f.tick)-excludedAt(prev?.tick||0),excludedAt(f.tick),
       ...fields.map(k=>diff(prev,f,i,k)),...byRoom,...fields.map(k=>s[k])])
 }
 prev=f
}
const csv=rows.map(r=>r.join(',')).join('\r\n')+'\r\n'
fs.writeFileSync(path.join(root,'intervals.csv'),csv)
const events={}
for(const j of n){
 const r=summary.rooms[j],h=[]
 let holder=-1
 for(const f of frames){
   const k=f.rooms[j].holder
   if(k!==holder){
     holder=k
     h.push({tick:f.tick,player:holder>=0?teams[holder]:'—'})
   }
 }
 const c=last.contest[j]
 const three=frames.findIndex(f=>f.contest[j].triple)
 events[r]={sameRoom:c.ticks,sameSource:c.same,allThree:c.triple,pairs:c.pairs,first:c.first,firstThree:three>0?[frames[three-1].tick+1,frames[three].tick]:null,
     energies:last.scores.map(s=>s.byRoom[j]),changes:h.length,firstHolders:h.slice(0,4)}
}
function snapshot(f){return f&&f.scores.map(s=>[s.rcl,s.harvested,s.remoteHarvest,s.returned,s.spent,s.upgrades,s.alive])}
const reserve=frames.find(f=>f.rooms[4].holder>=0)?.tick
const round=reserve&&Math.ceil(reserve/50)*50
const reach=summary.players.map((p,i)=>{
 const byRoom=last.scores[i].byRoom
 const loss=frames.findIndex(f=>f.rooms[4].holder>=0&&f.rooms[4].holder!==i)
 const afterwards=loss<0?null:frames.slice(loss+1)
 const stop=afterwards?.find(f=>f.scores[i].returned>frames[loss].scores[i].returned)
 let zeroWindow=0,since=null
 if(afterwards)for(let k=loss+1;k<frames.length;k++){
   const a=frames[k-1],b=frames[k]
   if(b.tick>last.tick)break
   if((summary.gaps||[]).some(g=>g.to>a.tick&&g.from<=b.tick)||b.scores[i].returned!==a.scores[i].returned)since=null
   else{
     since??=a.tick
     zeroWindow=Math.max(zeroWindow,b.tick-since)
   }
 }
 return {observedNoReturnTicks:loss<0?null:zeroWindow,areas:n.filter(j=>byRoom[j]>0),rcl5:p.milestones.rcl5||null,firstCompetingClaim:loss>=0?frames[loss].tick:null,nextReturn:stop?.tick||null,
  returnsNearClaim:round>=1000&&at(round+1000)?[diff(at(round-1000),at(round),i,'returned'),diff(at(round),at(round+1000),i,'returned')]:null}
})
const totals=last.scores.reduce((acc,s)=>acc+s.remoteHarvest,0)
const report={id,gaps:summary.gaps||[],verified:ready,asOf:last.tick,final:summary.end,frames:frames.length,trace:summary.trace,reach,events,
 share:last.scores.map(s=>+(100*s.remoteHarvest/totals).toFixed(2)),
 milestones:summary.players.map(p=>p.milestones),
 sampled:{},last10kFields:fields,last10k:at(last.tick-10000)?teams.map((_,i)=>fields.map(k=>diff(at(last.tick-10000),last,i,k))):null}
for(const t of new Set([4500,5000,6000,7000,10000,20000,24000,28000,30000,40000,50000,summary.end]))report.sampled[t]=snapshot(at(t))
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2))
console.log(JSON.stringify(report))

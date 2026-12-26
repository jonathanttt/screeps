'use strict'
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const view=process.argv.includes('--detail')
function sum(list,f){return list.reduce((a,b)=>a+f(b),0)}
const by={}
for(const f of fs.readdirSync(path.join(__dirname,'results')).filter(s=>s.endsWith('-12000.json'))){
 const r=JSON.parse(fs.readFileSync(path.join(__dirname,'results',f)))
 const own=r.players.findIndex(p=>p.version==='V21.A'),rival=r.players.findIndex(p=>p.version==='V10')
 const p=r.players[own],s=p.stats,t=r.players[rival].stats,a=r.players.find(q=>q.version==='V18.C')
 const first=r.frames.find(f=>f.creeps.some(c=>c[4]==='raider'))
 const threat=(r.events||[]).filter(e=>e.retreat?.started&&['slow','near','cutoff','unknown','closing'].includes(e.retreat.reason))
 const same=r.pairs.find(k=>[k.a,k.b].includes(own)&&[k.a,k.b].includes(rival))
 const row={name:f.slice(0,-11),home:r.rooms[p.room],score:s.upgrades,v10:t.upgrades,remote:s.remoteHarvest,back:s.returned,drop:s.delivered,v10remote:t.remoteHarvest,
   hits:s.hitsTaken,changes:s.switches,partial:s.partial,withdraw:s.retreats,reassign:s.reassigned,reuse:s.reused,reharvest:s.reharvest,reupgrade:s.reupgrade,
   contest:r.frames.filter(f=>f.choice?.reason==='contest').length,denial:r.frames.filter(f=>f.choice?.options?.some(o=>o.denial>0)).length,
   shared:same.mineTicks,attacks:a.stats.attacks,patrol:first?.tick||0,danger:threat.length}
 const k=r.seed+'-'+r.rotation
 ;(by[k]??={})[r.variant]={...row,steps:r.frames.filter(f=>[3000,4000,6000,9000,12000].includes(f.tick)).map(f=>[f.scores[own].upgrades,f.scores[rival].upgrades,f.scores[own].returned])}
 if(view)console.log(r.variant,k,row.home,s.upgrades,t.upgrades,s.remoteHarvest,s.returned,s.hitsTaken,s.switches,s.retreats,s.partial,s.reassigned,s.reused,row.denial,same.mineTicks,JSON.stringify(s.rooms),JSON.stringify(p.milestones))
}
const paired=Object.values(by).filter(q=>q.B&&q.C)
console.log('pairs',paired.length)
if(!paired.length)process.exit(0)
for(const v of ['B','C']){
 const a=paired.map(q=>q[v])
 console.log(v,JSON.stringify(Object.fromEntries(Object.keys(a[0]).filter(k=>typeof a[0][k]==='number').map(k=>[k,sum(a,r=>r[k])]))))
 console.log('lead over V10, first place wrt B, partial, reuse, exposed, shared, hits',a.filter(r=>r.score>r.v10).length,paired.filter(p=>p[v].score>p.B.score).length,...['partial','reuse','danger','shared','hits'].map(k=>a.filter(r=>r[k]>0).length))
 console.log('t3k/4k/6k/9k/12k [ours,rival,back]',JSON.stringify(a[0].steps.map((_,i)=>[0,1,2].map(j=>sum(a,r=>r.steps[i][j])))))
}

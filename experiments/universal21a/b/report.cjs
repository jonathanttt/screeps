'use strict'
const fs=require('fs'),path=require('path')
const read=(v)=>fs.readdirSync(path.join(__dirname,'results')).filter(k=>k.startsWith(v+'-')&&k.endsWith(('EGH'.includes(v)?'1500':'3000')+'.json')).map(k=>require('./results/'+k))
const sum=a=>a.reduce((x,y)=>x+y,0),who=(r,v='V21.A')=>r.players.find(p=>p.version===v)
for(const v of process.argv[2]||'ABCDIGEH'){
 const a=read(v)
 if(!a.length)continue
 const g=(r,f,q='V21.A')=>who(r,q).stats[f]
 const win=f=>a.filter(r=>g(r,f)>g(r,f,'V10')).length
 const all=(f,q)=>sum(a.map(r=>g(r,f,q)))
 const first=(r,q)=>who(r,q).milestones.remote??Infinity
 const summary=['remoteHarvest','returned','upgrades','harvest'].map(k=>[k,win(k),all(k),all(k,'V10')])
 console.log(v,a.length,'mined',a.filter(r=>isFinite(first(r))).length,'first',a.filter(r=>first(r)<first(r,'V10')).length,JSON.stringify(summary),'watch/retreat/hard/hits',...['watch','retreat','hard','hitsTaken'].map(f=>all(f)))
 if(process.argv.includes('--detail'))for(const r of a){
   const p=who(r), t=who(r,'V10'),x=p.stats,y=t.stats
   console.log([r.seed,r.rotation,r.rooms[p.room],p.milestones.cross,first(r),first(r,'V10'),x.remoteHarvest-y.remoteHarvest,x.returned-y.returned,x.upgrades-y.upgrades,x.harvest-x.remoteHarvest-y.harvest+y.remoteHarvest,p.milestones.watch,p.milestones.retreat,p.milestones.hard,x.hitsTaken].join(' '))
 }
}

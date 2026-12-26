'use strict'
// Compare completed checkpoints only. Score G needs the final replay ledgers.
const fs=require('node:fs'),path=require('node:path')
const {maps,ticks}=require('./protocol.json')
const data=maps.map(({seed,rotation})=>{
 function read(v){
  const f=path.join(__dirname,'..',v.toLowerCase(),'scratch',[v,seed,rotation,ticks].join('-')+'.log')
  if(!fs.existsSync(f))return []
  return fs.readFileSync(f,'utf8').split(/\r?\n/).filter(s=>s.startsWith('{"rotation"')&&s.endsWith('}')).map(s=>JSON.parse(s))
 }
 return {seed,p:read('P'),o:read('O')}
})
const ledger=maps.map(({seed,rotation})=>{
 const file=path.join(__dirname,'scratch',['P',seed,rotation,ticks].join('-')+'.log')
 if(!fs.existsSync(file))return []
 return fs.readFileSync(file,'utf8').split(/\r?\n/).filter(s=>s.startsWith('INVEST {')&&s.endsWith('}')).map(s=>JSON.parse(s.slice(7)))
})
const common=Math.min(...ledger.map(r=>r.length))
if(common){
 const states=ledger.map(r=>r[common-1])
 const keys=['started','reservers','reserveActions','bigMiners','extraTrucks','roads','homeRoads','sites','guards','controlled']
 console.log('T'+states[0].tick+' totals/worlds',Object.fromEntries(keys.map(k=>[k,states.reduce((s,r)=>s+r[k],0)+'/'+states.filter(r=>r[k]).length])))
}
const latest=data.map(r=>r.p.at(-1)?.tick||0)
const tick=Math.min(...latest)
console.log(new Date().toISOString(),latest.join(' '),'progress',latest.reduce((a,b)=>a+b,0)/(maps.length*ticks))
if(tick<500)process.exit(0)
const series=data.map(r=>[r.p,r.o].map(rows=>rows.find(x=>x.tick===tick)))
const hasBaseline=series.every(r=>r[1])
const stat=(i,v,k)=>series.map(a=>a[i].stats.find(p=>p[0]===v)[k])
function mean(a){return Math.round(a.reduce((p,x)=>p+x,0)/a.length)}
for(const [i,version,label] of [[1,'V21.A','O'],[0,'V21.A','P'],[0,'V10','V10'],[0,'V18.C','Counter+']]){
 if(i===1&&!hasBaseline)continue
 console.log(label,'mean upgrades/remote/returned',...[2,3,4].map(k=>mean(stat(i,version,k))))
}
for(const [i,v,name] of [[1,'V21.A','O'],[0,'V10','V10'],[0,'V18.C','Counter+']]){
 if(i===1&&!hasBaseline)continue
 console.log('P ahead on upgrades vs',name,stat(i,v,2).filter((x,j)=>stat(0,'V21.A',2)[j]>x).length)
}

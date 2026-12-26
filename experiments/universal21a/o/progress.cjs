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
 return {seed,o:read('O'),n:read('N')}
})
const latest=data.map(r=>r.o.at(-1)?.tick||0)
const tick=Math.min(...latest)
console.log(new Date().toISOString(),latest.join(' '),'progress',latest.reduce((a,b)=>a+b,0)/(maps.length*ticks))
if(tick<500)process.exit(0)
const series=data.map(r=>[r.o,r.n].map(rows=>rows.find(x=>x.tick===tick)))
const stat=(i,v,k)=>series.map(a=>a[i].stats.find(p=>p[0]===v)[k])
function mean(a){return Math.round(a.reduce((p,x)=>p+x,0)/a.length)}
for(const [i,version,label] of [[1,'V21.A','N'],[0,'V21.A','O'],[0,'V10','V10'],[0,'V18.C','Counter+']]){
 console.log(label,'mean upgrades/remote/returned',...[2,3,4].map(k=>mean(stat(i,version,k))))
}
console.log('O wins on upgrades vs [N,V10,Counter+]',[[1,'V21.A'],[0,'V10'],[0,'V18.C']].map(([i,v])=>stat(i,v,2).filter((x,j)=>stat(0,'V21.A',2)[j]>x).length))

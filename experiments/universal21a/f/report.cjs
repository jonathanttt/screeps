'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {metrics,total}=require('../e/report.cjs')
const candidate='V21.A'
function summarize({rounds,patrol,pilots=[]}){
 const pairs=[],duels=[]
 for(const f of rounds.filter(r=>r.variant==='F')){
   const e=rounds.find(r=>r.seed===f.seed&&r.i===f.i&&r.variant==='E')
   assert(e)
   const scores=(r,v)=>metrics(r,v)
   pairs.push({seed:f.seed,i:f.i,F:scores(f,candidate),E:scores(e,candidate),
     VF:scores(f,'V10'),VE:scores(e,'V10'),decisions:f.decisions})
 }
 const o={n:pairs.length}
 for(const k of ['F','E','VF','VE','decisions'])o[k]=total(pairs.map(p=>p[k]))
 const wins=(a,b,k='upgrade')=>pairs.filter(p=>p[a][k]>p[b][k]).length
 Object.assign(o,{beatsE:wins('F','E'),fWins:wins('F','VF'),eWins:wins('E','VE'),
   winsReturn:wins('F','VF','returned'),
   rows:pairs.map(p=>[p.seed,p.i,p.E.upgrade,p.VE.upgrade,p.F.upgrade,p.VF.upgrade])})
 const panel=(r,baseline)=>{
   const {victim,power,first,attacks,kills,damage,lostCost,lostCargo}=r.patrolData
   const v=r.players[victim].version
   const interval=(r,k)=>metrics(r,v,6000)[k]-metrics(r,v,4000)[k]
   const x={attacks,kills,damage,lostCost,lostCargo,engaged:+!!first}
   for(const k of ['upgrade','returned']){
     x[k]=interval(r,k)
     x['base_'+k]=interval(baseline,k)
     x['before_'+k]=metrics(r,v,4000)[k]-metrics(baseline,v,4000)[k]
   }
   x.final=metrics(r,v).upgrade
   return x
 }
 for(const [a,b] of [['P','T'],['H','V']]){
   const list=[]
   for(const r of patrol.filter(r=>r.variant===a)){
     const same=t=>t.seed===r.seed&&t.i===r.i
     const t=patrol.find(t=>same(t)&&t.variant===b)
     const base=rounds.find(t=>same(t)&&t.variant==='F')
     if(!t||!base)continue
     assert.equal(r.patrolData.power,t.patrolData.power)
     const F=panel(r,base),V10=panel(t,base)
     list.push({seed:r.seed,power:r.patrolData.power,F,V10})
   }
   const win=fn=>list.filter(({F,V10})=>fn(F,V10)).length
   o[a+b]={n:list.length,F:total(list.map(p=>p.F)),V10:total(list.map(p=>p.V10)),
     economy:win((f,v)=>f.upgrade>v.upgrade),survival:win((f,v)=>f.kills<v.kills),
     both:win((f,v)=>f.upgrade>v.upgrade&&f.kills<v.kills),
     tiedLosses:win((f,v)=>f.kills===v.kills),bothHit:win((f,v)=>f.engaged&&v.engaged)}
   duels.push(...list)
 }
 const matched=pilots.map(b=>[b,rounds.find(f=>f.variant==='F'&&f.seed===b.seed&&f.i===b.i)]).filter(pair=>pair[1])
 const filter=r=>{const {upgrade,returned,remoteCars,home,usedWork}=metrics(r,candidate,6000);return {upgrade,returned,remoteCars,home,usedWork}}
 const short=matched.map(([b,f])=>({seed:b.seed,B:filter(b),F:filter(f)}))
 const pilot={n:short.length,wins:short.filter(r=>r.B.upgrade>r.F.upgrade).length,
   B:total(short.map(row=>row.B)),F:total(short.map(row=>row.F)),short}
 return {...o,duels,pilot}
}
if(require.main===module){
 const dir=process.argv[2]||path.join(__dirname,'scratch','preview')
 console.log(JSON.stringify(summarize(JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))))))
}
module.exports={summarize}

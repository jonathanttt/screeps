'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib'),assert=require('node:assert/strict')
const {validate}=require('./audit.cjs'),{seeds}=require('./match.cjs')
const variants=['I0','I1','I2','I3','I4','P','C']
const times=[3000,6000,8000,10000,12000,15000,18000,20000]
const value=(s,l)=>l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2
const id=(v,i)=>[v,seeds[i],i,20000].join('-')
const fileName=(v,i)=>path.join(__dirname,'results',id(v,i)+'.json')
const read=(v,i)=>JSON.parse(fs.readFileSync(fileName(v,i)))
function precheck(r,b,until){
 const x=r.frames.find(f=>f.tick===until),y=b.frames.find(f=>f.tick===until)
 const gap=v=>{
   const j=r.players.findIndex(p=>p.version===v)
   return value(x.scores[j],x.ledger[j])-value(y.scores[j],y.ledger[j])
 }
 return {until,own:gap('V21.A'),v10:gap('V10'),attacker:gap('V18.C')}
}
function summary(r,file,sha){
 const {decisions,cost,flow,ledger,variant,seed,rotation:i,limit:n,switches,account,orders,duel}=r
 const splits=r.frames.filter(f=>times.includes(f.tick)).map(({tick,scores,cost,ledger})=>({tick,scores,cost,ledger}))
 const players=r.players.map(({version,room,spawn,stats,milestones})=>({version,room,spawn,stats,milestones}))
 return {decisions,cost,flow,ledger,variant,seed,i,n,switches,splits,players,file,sha,account,orders,duel}
}
function pack(dir,preview=false){
 const rounds=[],pilots=[],csv=['variant,seed,rotation,limit,room,player,rcl3,rcl4,rcl5,rcl,upgrades,homeHarvest,returned,remoteCarCost,spawnCost,constructionCost,liquid,creepValue,spawningValue,builtValue,towerValue,value,damage,removed,raidCost,escortCost,reconCost,trialTruckCost,trialTruckReturned,trialTruckDelivered,programSha256']
 fs.mkdirSync(dir,{recursive:true})
 for(const i of [0,1,2]){
   const cases={}
   for(const v of variants){
     if(preview&&!fs.existsSync(fileName(v,i)))continue
     const r=cases[v]=read(v,i)
     validate(r,v,r.seed,i)
     const b=z.gzipSync(JSON.stringify(r),{level:9})
     const sha=crypto.createHash('sha256').update(b).digest('hex')
     const file=id(v,i)+'-'+sha.slice(0,10)+'.bin'
     fs.writeFileSync(path.join(dir,file),b)
     const row=summary(r,file,sha)
     if(v.length===1)pilots.push(row)
     else rounds.push(row)
     for(const [j,p] of r.players.entries()){
       const t=p.milestones,s=p.stats,c=r.cost[j],l=r.ledger[j],is=p.version==='V21.A',a=r.account.sides[j]
       const recon=is?r.orders.filter(o=>o.tag==='recon').reduce((n,o)=>n+o.cost,0):0
       csv.push([v,r.seed,i,r.limit,r.rooms[p.room],is?v:p.version,t.rcl3,t.rcl4,t.rcl5,s.rcl,s.upgrades,
         s.harvest-s.remoteHarvest,s.returned,c.remoteCars,c.spawn,c.build,l.liquid,l.creepValue,l.spawningValue,
         l.builtValue,l.towerValue,value(s,l),l.damage,r.account.combat.reduce((n,m)=>n+m[j].removed,0),
         a.raidCost,a.escortCost,recon,a.truckCost,a.truckReturned,a.truckDelivered,p.hash].join(','))
     }
   }
   if(cases.I1)for(const r of Object.values(cases)){
     assert.deepEqual(r.players.map(p=>[p.version,p.room,p.spawn,p.version==='V21.A'?null:p.hash]),
       cases.I1.players.map(p=>[p.version,p.room,p.spawn,p.version==='V21.A'?null:p.hash]))
     assert.deepEqual(r.duel.targets,cases.I1.duel.targets)
   }
   if(cases.I1&&cases.P&&cases.C){
     const until=Math.floor((Math.min(cases.P.orders[0].tick,cases.C.orders[0].tick)-1)/50)*50
     for(const p of pilots.filter(x=>x.i===i))p.precheck=precheck(cases[p.variant],cases.I1,until)
   }
 }
 if(!preview){
   assert.equal(rounds.length,15)
   assert.equal(pilots.length,6)
   assert.equal(csv.length,64)
 }
 const disabled=rounds.length===15&&pilots.length===6?require('./disable.cjs').summarize('i'):[]
 for(const name of ['app.js','style.css','index.html']){
   const src=path.join(__dirname,'web',name)
   if(!preview||fs.existsSync(src))fs.copyFileSync(src,path.join(dir,name))
 }
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds,pilots,disabled})+'\n')
 fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
 console.log(rounds.length,'audited',rounds.length*20000,'ticks, paired',pilots.length,'survivor samples',disabled.length)
}
if(require.main===module){
 const a=process.argv[2]
 assert(a==='--preview'||path.basename(a)==='v21i')
 pack(a==='--preview'?path.join(__dirname,'scratch','preview'):path.resolve(a),a==='--preview')
}
module.exports={pack,read,summary,value,precheck}

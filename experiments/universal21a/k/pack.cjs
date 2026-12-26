'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib'),assert=require('node:assert/strict')
const {validate}=require('../i/audit.cjs'),{seeds}=require('../i/match.cjs')
const variants=['K','J','I4']
const times=[3000,6000,8000,10000,12000,15000,18000,20000]
const value=(s,l)=>l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2
const id=(v,i)=>[v,seeds[i],i,20000].join('-')
const fileName=(v,i)=>path.join(__dirname,v==='I4'?'../i':v==='J'?'../j':'.','results',id(v,i)+'.json')
const read=(v,i)=>JSON.parse(fs.readFileSync(fileName(v,i)))
// Longest plateau after first positive inbound sample. The exact start and
// end of an outage can be up to a sample interval away.
function plateau(run){
  const i=run.players.findIndex(p=>p.version==='V21.A')
  let prev=0,start=0,best={length:0}
  for(const f of run.frames){
    const n=f.scores[i].returned
    if(n>prev)start=f.tick
    if(n>0&&f.tick-start>best.length)best={start,end:f.tick,length:f.tick-start,returned:n}
    prev=n
  }
  return best
}

function summary(r,file,sha){
 const {decisions,cost,flow,ledger,variant,seed,rotation:i,limit:n,switches,account,orders,duel}=r
 const splits=r.frames.filter(f=>times.includes(f.tick)).map(({tick,scores,cost,ledger})=>({tick,scores,cost,ledger}))
 const players=r.players.map(({version,room,spawn,stats,milestones})=>({version,room,spawn,stats,milestones}))
 return {decisions,cost,flow,ledger,variant,seed,i,n,switches,splits,players,file,sha,account,orders,duel,plateau:plateau(r),policy:r.policy}
}
function pack(dir,preview=false){
 const rounds=[],pilots=[],csv=['variant,seed,rotation,limit,room,player,rcl3,rcl4,rcl5,rcl,upgrades,homeHarvest,returned,remoteCarCost,spawnCost,constructionCost,liquid,creepValue,spawningValue,builtValue,towerValue,value,damage,removed,raidCost,escortCost,reconCost,trialTruckCost,trialTruckReturned,trialTruckDelivered,programSha256']
 fs.mkdirSync(dir,{recursive:true})
 for(const i of [0,1,2]){
   const cases={}
   for(const v of variants){
     if(preview&&!fs.existsSync(fileName(v,i)))continue
     const r=cases[v]=read(v,i)
     const scenario=v==='K'?require('./match.cjs'):v==='J'?require('../j/match.cjs'):require('../i/match.cjs')
     validate(r,v,seeds[i],i,scenario.match)
     if(v!=='I4'){
       const p=r.policy
       assert.equal(Object.values(p.reasons).reduce((s,n)=>s+n,0),r.limit)
       assert(p.spawns.length>0)
       if(v==='K'){
         assert.equal(Object.values(p.k.reroute).reduce((n,x)=>n+x,0),r.limit)
         assert.deepEqual(p.k.orders.map(o=>o.tick),r.orders.map(o=>o.tick))
         assert(r.frames.some(f=>f.switchI.k))
       }
       assert(p.floorTicks<=r.limit&&p.reserveTicks<=r.limit)
       assert(r.frames.some(f=>f.switchI.j))
       assert(!p.reasons.unset,'policy was not observed on all ticks')
     }
     const b=z.gzipSync(JSON.stringify(r),{level:9})
     const sha=crypto.createHash('sha256').update(b).digest('hex')
     const file=id(v,i)+'-'+sha.slice(0,10)+'.bin'
     fs.writeFileSync(path.join(dir,file),b)
     const row=summary(r,file,sha)
     rounds.push(row)
     for(const [j,p] of r.players.entries()){
       const t=p.milestones,s=p.stats,c=r.cost[j],l=r.ledger[j],is=p.version==='V21.A',a=r.account.sides[j]
       const recon=is?r.orders.filter(o=>o.tag==='recon').reduce((n,o)=>n+o.cost,0):0
       csv.push([v,r.seed,i,r.limit,r.rooms[p.room],is?v:p.version,t.rcl3,t.rcl4,t.rcl5,s.rcl,s.upgrades,
         s.harvest-s.remoteHarvest,s.returned,c.remoteCars,c.spawn,c.build,l.liquid,l.creepValue,l.spawningValue,
         l.builtValue,l.towerValue,value(s,l),l.damage,r.account.combat.reduce((n,m)=>n+m[j].removed,0),
         a.raidCost,a.escortCost,recon,a.truckCost,a.truckReturned,a.truckDelivered,p.hash].join(','))
     }
   }
   if(cases.I4)for(const r of Object.values(cases)){
     assert.deepEqual(r.players.map(p=>[p.version,p.room,p.spawn,p.version==='V21.A'?null:p.hash]),
       cases.I4.players.map(p=>[p.version,p.room,p.spawn,p.version==='V21.A'?null:p.hash]))
     assert.deepEqual(r.duel.targets,cases.I4.duel.targets)
   }
   if(cases.I4)for(const trial of Object.values(cases)){
     for(const k of ['engine','terrain','rooms','coords','controllers','sites'])assert.deepEqual(cases.I4[k],trial[k])
   }
 }
 if(!preview){
   assert.equal(rounds.length,9)
   assert.equal(csv.length,28)
 }
 const disabled=rounds.length===9?[...require('../i/disable.cjs').summarize('i').filter(s=>s.variant==='I4'),...require('../i/disable.cjs').summarize('j'),...require('../i/disable.cjs').summarize('k')]:[]
 for(const name of ['app.js','style.css','index.html']){
   const src=path.join(__dirname,'web',name)
   if(!preview||fs.existsSync(src))fs.copyFileSync(src,path.join(dir,name))
 }
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds,pilots,disabled})+'\n')
 fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
 console.log(rounds.length,'audited',rounds.length*20000,'ticks including baseline','survivor samples',disabled.length)
}
if(require.main===module){
 const a=process.argv[2]
 assert(a==='--preview'||path.basename(a)==='v21k')
 pack(a==='--preview'?path.join(__dirname,'scratch','preview'):path.resolve(a),a==='--preview')
}
module.exports={pack,read,summary,value,plateau}

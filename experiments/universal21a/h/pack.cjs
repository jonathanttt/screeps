'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib'),assert=require('node:assert/strict')
const {validate}=require('./audit.cjs'),{seeds}=require('./match.cjs')
const variants=Array.from({length:9},(_,i)=>'H'+i)
const times=[3000,6000,8000,10000,12000,15000,18000,20000]
const value=(s,l)=>l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2
const id=(v,i)=>[v,seeds[i],i,20000].join('-')
const read=(v,i)=>JSON.parse(fs.readFileSync(path.join(__dirname,'results',id(v,i)+'.json')))
function prefix(r,ref,end){
 assert.deepEqual(r.players.map(p=>[p.room,p.spawn,p.version,p.version==='V21.A'?null:p.hash]),
   ref.players.map(p=>[p.room,p.spawn,p.version,p.version==='V21.A'?null:p.hash]))
 const audit={first:null,until:0,own:0,opponent:0,maxOwn:0}
 const j=r.players.findIndex(p=>p.version==='V21.A'),k=r.players.findIndex(p=>p.version==='V10')
 for(const [i,f] of r.frames.entries()){
   if(f.tick>end)break
   const other=ref.frames[i]
   assert.equal(f.tick,other.tick)
   assert.equal(f.switchH.phase,'F')
   const change=p=>value(f.scores[p],f.ledger[p])-value(other.scores[p],other.ledger[p])
   audit.until=f.tick
   audit.own=change(j)
   audit.opponent=change(k)
   audit.maxOwn=Math.max(audit.maxOwn,Math.abs(audit.own))
   // Official-engine matches are independent starts. Check path differences
   // without removing inconvenient results or treating a seed as a save file.
   if(!audit.first&&['scores','cost','ledger','flow'].some(key=>JSON.stringify(f[key])!==JSON.stringify(other[key])))audit.first=f.tick
 }
 return audit
}
function summary(r,file,sha){
 const {decisions,cost,flow,ledger,variant,seed,rotation:i,limit:n,switches,fleetSummary}=r
 const splits=r.frames.filter(f=>times.includes(f.tick)).map(({tick,scores,cost,ledger})=>({tick,scores,cost,ledger}))
 const players=r.players.map(({version,room,spawn,stats,milestones})=>({version,room,spawn,stats,milestones}))
 return {decisions,cost,flow,ledger,variant,seed,i,n,switches,fleetSummary,splits,players,file,sha}
}
function pack(dir,preview=false){
 const rounds=[],pilots=[],attacks=[],csv=['variant,seed,rotation,limit,room,player,firstSwitch,changes,finalPhase,rcl3,rcl4,rcl5,rcl,upgrades,homeHarvest,returned,remoteCarCost,spawnCost,constructionCost,liquid,creepValue,spawningValue,builtValue,towerValue,value,damage,attackDeaths,pressure,programSha256']
 fs.mkdirSync(dir,{recursive:true})
 for(const i of [0,1,2]){
   let ref
   for(const v of [...variants,...(i===2?['J']:[]),'A2','A8']){
     if(preview&&!fs.existsSync(path.join(__dirname,'results',id(v,i)+'.json')))continue
     const r=read(v,i)
     validate(r,v,r.seed,i)
     if(v==='H0')ref=r
     const comparison=!r.pressure&&v!=='J'&&v!=='H1'&&v!=='H0'&&ref?prefix(r,ref,(r.switches[1]?.tick||20001)-1):null
     const b=z.gzipSync(JSON.stringify(r),{level:9})
     const sha=crypto.createHash('sha256').update(b).digest('hex')
     const file=id(v,i)+'-'+sha.slice(0,10)+'.bin'
     fs.writeFileSync(path.join(dir,file),b)
     if(r.pressure){
       const base=read('H'+v[1],i)
       const j=r.players.findIndex(p=>p.version==='V18.C')
       for(const [n,p] of r.players.entries()){
         if(n!==j)assert.equal(p.hash,base.players[n].hash)
         assert.deepEqual(p.spawn,base.players[n].spawn)
       }
       const pre=r.frames.find(f=>f.tick===3950),control=base.frames.find(f=>f.tick===3950)
       const before=pre.scores.map((s,n)=>value(s,pre.ledger[n])-value(control.scores[n],control.ledger[n]))
       attacks.push({...summary(r,file,sha),duel:r.duel,before})
     }else if(v==='J')pilots.push(summary(r,file,sha))
     else rounds.push({...summary(r,file,sha),prefix:comparison})
     for(const [j,p] of r.players.entries()){
       const t=p.milestones,s=p.stats,c=r.cost[j],l=r.ledger[j],is=p.version==='V21.A'
       csv.push([v,r.seed,i,r.limit,r.rooms[p.room],is?v:p.version,is?r.switches[1]?.tick:null,
         is?r.switches.length-1:null,is?r.switches.at(-1).phase:null,t.rcl3,t.rcl4,t.rcl5,s.rcl,s.upgrades,
         s.harvest-s.remoteHarvest,s.returned,c.remoteCars,c.spawn,c.build,l.liquid,l.creepValue,l.spawningValue,
         l.builtValue,l.towerValue,value(s,l),l.damage,l.attackDeaths,+r.pressure,p.hash].join(','))
     }
   }
 }
 let planner=null
 if(!preview||rounds.length===27){
   assert.equal(rounds.length,27)
   if(!preview){assert.equal(pilots.length,1);assert.equal(attacks.length,6)}
   assert.equal(csv.length,82+(pilots.length+attacks.length)*3)
   planner=require('./planner.cjs').summarize({rounds})
 }
 for(const name of ['app.js','style.css','index.html']){
   const src=path.join(__dirname,'web',name)
   if(!preview||fs.existsSync(src))fs.copyFileSync(src,path.join(dir,name))
 }
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds,planner,pilots,attacks})+'\n')
 fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
 console.log(rounds.length,'audited',rounds.length*20000,'ticks, diagnostic',pilots.length,'raids',attacks.length)
}
if(require.main===module){
 const a=process.argv[2]
 assert(a==='--preview'||path.basename(a)==='v21h')
 pack(a==='--preview'?path.join(__dirname,'scratch','preview'):path.resolve(a),a==='--preview')
}
module.exports={pack,read,summary,value,prefix}

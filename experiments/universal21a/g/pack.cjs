'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {series,analyze}=require('./model.cjs')
const {validate}=require('../f/audit.cjs')
const {seeds}=require('../f/match.cjs')
const players={'V21.A':'',V10:'V','V18.C':'H'}
const names=['liquid','creepValue','spawningValue','builtValue','towerValue']
function check(l){
 assert(Object.values(l).every(n=>Number.isSafeInteger(n)&&n>=0))
 assert(names.every(k=>Object.hasOwn(l,k)))
 assert.equal(l.liquid,l.spawnEnergy+l.extensionEnergy+l.creepEnergy+l.storageEnergy+l.towerEnergy+l.otherEnergy)
 assert.equal(l.builtValue,l.roadValue+l.extensionValue+l.storageValue+l.towerValue+l.otherBuilt)
}
function collect(rows,seed,i){
 const maps={}
 let reference
 for(const v of ['E','F']){
   const r=JSON.parse(fs.readFileSync(path.join(__dirname,'results',[v,seed,i,12000].join('-')+'.json')))
   validate(r,v,seed,i)
   assert.deepEqual(r.ledger,r.frames.at(-1).ledger)
   const setup=r.players.map(p=>[p.room,p.spawn,p.version,p.version==='V21.A'?null:p.hash])
   if(reference)assert.deepEqual(setup,reference)
   reference=setup
   for(const [j,p] of r.players.entries()){
     const key=players[p.version]+v
     const zero=Object.fromEntries(Object.keys(r.ledger[j]).map(k=>[k,0]))
     zero.spawnEnergy=zero.liquid=300
     const details=[zero],cost=[{remoteCars:0,homeCars:0,upgraderSpawn:0,tower:0}]
     const points=[{tick:0,liquid:300,upgrade:0,units:0,industry:0,defense:0,home:0,returned:0,spawn:0,build:0,repair:0}]
     for(const f of r.frames){
       const l=f.ledger[j],s=f.scores[j],c=f.cost[j]
       check(l)
       assert.equal(l.spawnEnergy+l.extensionEnergy,s.bank)
       assert.equal(c.upgrade,s.upgrades)
       if(f.tick%250)continue
       details.push(l)
       cost.push(c)
       points.push({tick:f.tick,liquid:l.liquid,upgrade:s.upgrades,units:l.creepValue+l.spawningValue,
         industry:l.builtValue-l.towerValue,defense:l.towerValue,home:s.harvest-s.remoteHarvest,
         returned:s.returned,spawn:c.spawn,build:c.build,repair:c.repair})
     }
     assert.equal(points.length,49)
     maps[key]=series(points)
     maps[key].forEach((x,t)=>{
       const {remoteCars,homeCars,upgraderSpawn,tower}=cost[t]
       rows.push({seed,rotation:i,match:v,player:key,room:r.rooms[p.room],...x,...details[t],remoteCars,homeCars,upgraderSpawn,tower})
     })
   }
 }
 return maps
}
function pack(dest){
 const rows=[]
 const data=analyze(seeds.map((seed,i)=>collect(rows,seed,i)),seeds)
 const gap=(k,t=12000,seed=null)=>rows.reduce((n,r)=>{
   if(r.tick!==t||(seed!==null&&r.seed!==seed))return n
   return n+(r.player==='F'?1:r.player==='E'?-1:0)*r[k]
 },0)
 const worst=data.sensitivity.FE.maps.reduce((a,b)=>a.baseline<b.baseline?a:b)
 const late=k=>gap(k,12000,worst.seed)-gap(k,9000,worst.seed)
 data.focus={seed:worst.seed,gap:worst.baseline,omit:worst.omit,lateCars:late('remoteCars'),
   lateReturn:late('returned'),lateUpgrade:late('upgrade'),cargo:gap('creepEnergy'),
   bank:gap('spawnEnergy')+gap('extensionEnergy'),spawning:gap('spawningValue')}
 data.engine='4.4.3'
 data.drivers=require('./drivers.cjs').summarize()
 const keys=Object.keys(rows[0])
 assert.equal(rows.length,882)
 assert(rows.every(row=>keys.every(k=>typeof row[k]==='string'?/^[a-zA-Z0-9]+$/.test(row[k]):Number.isFinite(row[k]))))
 const csv=[keys,...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.join(',')).join('\n')+'\n'
 fs.mkdirSync(dest,{recursive:true})
 for(const f of ['index.html','app.js','style.css'])fs.copyFileSync(path.join(__dirname,'web',f),path.join(dest,f))
 fs.writeFileSync(path.join(dest,'report.json'),JSON.stringify(data)+'\n')
 fs.writeFileSync(path.join(dest,'ledger.csv'),csv)
 for(const [k,s] of Object.entries(data.sensitivity))
   console.log(k,s.baseline,s.wins,s.ties,s.min,s.max,data.validation[k])
}
if(require.main===module){
 const a=process.argv[2]
 assert(a==='--preview'||path.basename(a)==='v21g')
 pack(a==='--preview'?path.join(__dirname,'scratch','preview'):path.resolve(a))
}
module.exports={collect,pack}

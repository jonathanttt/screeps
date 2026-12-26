'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),z=require('node:zlib'),crypto=require('node:crypto')
const {value,summary}=require('./pack.cjs')
const {seeds}=require('./match.cjs')
const {validate}=require('../i/audit.cjs')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
function pack(dir){
 const rounds=[],keys=new Map(),csv=['variant,seed,pressure,ticks,candidate,v10,third,vsV10pct,marginTo120pct,beatsBoth,passed,upgrades,homeHarvest,remoteReturned,spawn,build,military,damage,deaths,attackerPurchases,programSha256']
 fs.mkdirSync(dir,{recursive:true})
 const same=(label,v)=>{
   if(keys.has(label))assert.deepEqual(v,keys.get(label),label)
   else keys.set(label,v)
 }
 for(const variant of ['K','Press','Kplus','Block','Lean','Scout'])for(const pressureCase of ['standard','none','strong'])for(const [i,seed] of seeds.entries()){
   const base=variant==='K'&&pressureCase==='standard'
   const id=base?'K':variant+'_'+pressureCase
   const name=[id,seed,i,20000].join('-')
   const src=path.join(__dirname,'results',name+'.json')
   if(!fs.existsSync(src))continue
   const r=JSON.parse(fs.readFileSync(src))
   const match=base?require('./match.cjs').match:require('./scenarios.cjs').match
   validate(r,id,seed,i,match)
   const [k,v,a]=['V21.A','V10','V18.C'].map(n=>r.players.findIndex(p=>p.version===n))
   same('arena'+seed,[r.terrain,r.coords,r.controllers,r.rooms,r.players.map(p=>[p.room,p.spawn,p.version])])
   same('v10'+seed,r.players[v].hash)
   same('candidate'+variant+seed,r.players[k].hash)
   same('third'+pressureCase+seed,r.players[a].hash)
   if(['Press','Scout'].includes(variant))assert(r.orders.every(o=>o.tag==='recon'),'Unexpected combat purchase')
   const [cand,v10,third]=[k,v,a].map(j=>value(r.players[j].stats,r.ledger[j]))
   const passed=5*cand>=6*v10&&cand>third
   const s=r.players[k].stats,c=r.cost[k],l=r.ledger[k],ac=r.account.sides[k]
   csv.push([variant,seed,pressureCase,r.limit,cand,v10,third,((cand/v10-1)*100).toFixed(3),((5*cand-6*v10)/5).toFixed(1),
     cand>Math.max(v10,third),passed,s.upgrades,s.harvest-s.remoteHarvest,s.returned,c.spawn,c.build,ac.raidCost+ac.escortCost,l.damage,l.attackDeaths,r.account.sides[a].raidCount,r.players[k].hash].join(','))
   const buf=z.gzipSync(JSON.stringify(r),{level:9}),digest=sha(buf)
   const file=name+'-'+digest.slice(0,10)+'.bin'
   fs.writeFileSync(path.join(dir,file),buf)
   rounds.push({...summary(r,file,digest),variant,pressureCase})
 }
 if(path.basename(dir)==='goal20')assert.equal(rounds.filter(r=>r.variant==='K').length,9)
 for(const f of ['index.html','style.css','app.js'])fs.copyFileSync(path.join(__dirname,'goalweb',f),path.join(dir,f))
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds,pilots:[]})+'\n')
 fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
 console.log('Audited',rounds.length,'matches,',rounds.length*20000,'ticks')
 for(const line of csv)console.log(line.split(',').slice(0,11).join(' '))
}
const arg=process.argv[2]||'--preview'
assert(arg==='--preview'||path.basename(arg)==='goal20')
pack(arg==='--preview'?path.join(__dirname,'scratch','goal-preview'):path.resolve(arg))

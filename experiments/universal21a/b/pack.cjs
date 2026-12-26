'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),z=require('zlib'),assert=require('node:assert/strict')
const {validate}=require('./audit.cjs')
const preview=process.argv.includes('--preview')
const dir=preview?path.join(__dirname,'scratch','preview'):path.resolve(process.argv[2])
const seeds=[826738,146581,702912,966945]
const rounds=[],csv=['variant,seed,rotation,ticks,seat,player,firstCross,firstHarvest,firstReturn,firstUpgrade,rcl2,rcl3,rcl,upgrades,homeHarvest,remoteHarvest,returned,attacks,hitsTaken,watchTicks,retreatTicks,hardTicks,firstWatch,firstRetreat,firstHit,programSha256']
fs.mkdirSync(dir,{recursive:true})
for(const variant of 'ABCDIGEH')for(const seed of seeds)for(let i=0;i<3;i++){
 const n='GEH'.includes(variant)?1500:3000
 const id=[variant,seed,i,n].join('-'),input=path.join(__dirname,'results',id+'.json')
 if(preview&&!fs.existsSync(input))continue
 const r=JSON.parse(fs.readFileSync(input))
 validate(r,variant,seed,i)
 const b=z.gzipSync(JSON.stringify(r),{level:9})
 const sha=crypto.createHash('sha256').update(b).digest('hex')
 const file=id+'-'+sha.slice(0,10)+'.bin'
 fs.writeFileSync(path.join(dir,file),b)
 const splits=r.frames.filter(f=>[500,1000,1500,2000,3000].includes(f.tick)).map(f=>({tick:f.tick,scores:f.scores.map(({harvest,remoteHarvest,returned,upgrades})=>({harvest,remoteHarvest,returned,upgrades}))}))
 rounds.push({variant,seed,i,n,splits,players:r.players.map(({version,room,spawn,stats,milestones})=>({version,room,spawn,stats,milestones})),pairs:r.pairs,file,sha})
 for(const p of r.players){
  const s=p.stats,t=p.milestones
  csv.push([variant,seed,i,n,r.rooms[p.room],p.version==='V21.A'?'V21.'+(variant==='A'?'A':'B-'+variant):p.version,t.cross,t.remote,t.firstReturn,t.upgrade,t.rcl2,t.rcl3,s.rcl,s.upgrades,s.harvest-s.remoteHarvest,s.remoteHarvest,s.returned,s.attacks,s.hitsTaken,s.watch,s.retreat,s.hard,t.watch,t.retreat,t.hit,p.hash].join(','))
 }
}
if(!preview){assert.equal(rounds.length,96);assert.equal(rounds.reduce((a,x)=>a+x.n,0),234000)}
for(const name of ['app.js','style.css','index.html'])if(!preview||fs.existsSync(path.join(__dirname,'web',name)))fs.copyFileSync(path.join(__dirname,'web',name),path.join(dir,name))
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds})+'\n')
fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
console.log(rounds.length,'audited',rounds.reduce((a,x)=>a+x.n,0),'ticks')

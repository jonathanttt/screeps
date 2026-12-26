'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),z=require('zlib'),assert=require('node:assert/strict')
const {validate}=require('./audit.cjs'),{seeds}=require('./match.cjs')
const preview=process.argv.includes('--preview')
const dir=preview?path.join(__dirname,'scratch','preview'):path.resolve(process.argv[2])
const fields=['picked','dropped','spent','ground','decay','taken','poached','inbound','outbound','transit','delivered','capacityTicks','cargoTicks','residual']
const costs=['spawn','cars','homeCars','remoteCars','upgraderSpawn','homeCarCount','remoteCarCount','upgraderCount','build','repair','tower','upgrade','workTicks','emptyWork','rangeWork','usedWork']
const counters=['flexTicks','protectedTicks','blockedCars','fundDenied','conflicts','riskWork','riskReturn','riskEvacuate']
const rounds=[],patrol=[],pilots=[],csv=['variant,seed,rotation,limit,seat,player,firstCross,firstRemote,firstReturn,rcl2,rcl3,rcl4,rcl5,rcl,upgrades,homeHarvest,remoteHarvest,returned,attacks,hitsTaken,activeRooms,targetChanges,ordersToWithdraw,ticksSplit,reassigned,productive,reassignedHarvest,reassignedUpgrade,accountedDelivery,firstHit,firstChange,firstWithdraw,firstReassign,firstReuse,programSha256,remoteSha256,finishedTowers,patrolVictimSeat,patrolFirstHit,patrolHits,patrolKills,attackParts,damage,lostCost,lostCargo,'+[...fields,...costs,...counters].join(',')]
fs.mkdirSync(dir,{recursive:true})
for(const variant of 'EFPTHVB')for(const seed of seeds)for(let i=0;i<3;i++){
 const test='PTHVB'.includes(variant)
 if(test&&seeds.indexOf(seed)!==i)continue
 const n=test?6000:12000,id=[variant,seed,i,n].join('-'),input=path.join(__dirname,variant==='E'?'../e/results':'results',id+'.json')
 if(preview&&!fs.existsSync(input))continue
 const r=JSON.parse(fs.readFileSync(input))
 validate(r,variant,seed,i)
 const b=z.gzipSync(JSON.stringify(r),{level:9})
 const sha=crypto.createHash('sha256').update(b).digest('hex')
 const file=id+'-'+sha.slice(0,10)+'.bin'
 fs.writeFileSync(path.join(dir,file),b)
 const splits=r.frames.filter(f=>[3000,4000,6000,9000,12000].includes(f.tick)).map(({tick,scores,cost})=>({tick,scores,cost}))
 const k=r.players.findIndex(p=>p.version==='V21.A'),other=r.players.findIndex(p=>p.version==='V10')
 const same=r.pairs.find(p=>[p.a,p.b].includes(k)&&[p.a,p.b].includes(other))
 const evidence={overlap:same.mineTicks,same:same.sameTicks,
   bonus:r.frames.filter(f=>f.choice?.options?.some(o=>o.denial>0)).length,
   chosen:r.frames.filter(f=>f.choice?.reason==='contest').length,
   first:r.frames.find(f=>f.choice?.options?.some(o=>o.denial>0))?.tick}
 const staff=r.players.map((p,j)=>{
   let up=0,empty=0,cars=0
   for(const f of r.frames.slice(1))for(const c of f.creeps)if(c[0]===j){
     if(c[4]==='u'){up++; if(c[5]===0)empty++}
     if(c[4]==='rc'||c[4]==='c')cars++
   }
   const towers=r.frames.at(-1).structures.filter(([room,x,y,type,owner])=>room===p.room&&type==='tower'&&owner===j).length
   return {up,empty,cars,frames:r.frames.length-1,towers}
 })
 const output=variant==='B'?pilots:test?patrol:rounds
 output.push({decisions:r.decisions,staff,cost:r.cost,remoteHash:r.remoteHash,patrolData:r.patrolData,flow:r.flow,variant,seed,i,n,splits,evidence,players:r.players.map(({version,room,spawn,stats,milestones})=>({version,room,spawn,stats,milestones})),pairs:r.pairs,file,sha})
 for(const [j,p] of r.players.entries()){
  const s=p.stats,t=p.milestones,c=p.version==='V21.A'
  csv.push([variant,seed,i,n,r.rooms[p.room],c?(variant==='E'?'V21.E':variant==='B'?'V21.F-baseCapacity':'V21.F'):p.version,t.cross,t.remote,t.firstReturn,t.rcl2,t.rcl3,t.rcl4,t.rcl5,s.rcl,s.upgrades,s.harvest-s.remoteHarvest,s.remoteHarvest,s.returned,s.attacks,s.hitsTaken,Object.keys(s.rooms).length,c?s.switches:null,...(c?[s.retreats,s.partial,s.reassigned,s.reused,s.reharvest,s.reupgrade]:Array(6).fill('')),c?s.delivered:null,t.hit,t.switch,t.retreat,t.reassign,t.reuse,p.hash,c?r.remoteHash:null,staff[j].towers,r.patrolData?.victim,r.patrolData?.first,r.patrolData?.attacks,r.patrolData?.kills,r.patrolData?.power,r.patrolData?.damage,r.patrolData?.lostCost,r.patrolData?.lostCargo,...fields.map(k=>r.flow[j][k]),...costs.map(k=>r.cost[j][k]),...counters.map(k=>c?r.decisions?.[k]:null)].join(','))
 }
}
const all=[...rounds,...patrol,...pilots]
if(!preview){
 assert.equal(rounds.length,18)
 assert.equal(patrol.length,12)
 assert.equal(pilots.length,3)
 assert.equal(all.reduce((a,x)=>a+x.n,0),306000)
 for(const d of rounds.filter(x=>x.variant==='F')){
   const other=all.filter(x=>x.seed===d.seed&&x.i===d.i)
   for(const x of other){
     assert.deepEqual(x.players.map(p=>[p.version,p.room,p.spawn]),d.players.map(p=>[p.version,p.room,p.spawn]))
     assert.equal(d.remoteHash===x.remoteHash,x.variant!=='E')
   }
 }
}
for(const name of ['app.js','style.css','index.html'])if(!preview||fs.existsSync(path.join(__dirname,'web',name)))fs.copyFileSync(path.join(__dirname,'web',name),path.join(dir,name))
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds,patrol,pilots})+'\n')
fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
console.log(all.length,'audited',all.reduce((a,x)=>a+x.n,0),'ticks')

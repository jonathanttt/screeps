'use strict'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),z=require('zlib'),assert=require('node:assert/strict')
const {validate}=require('./audit.cjs'),{seeds}=require('./match.cjs')
const preview=process.argv.includes('--preview')
const dir=preview?path.join(__dirname,'scratch','preview'):path.resolve(process.argv[2])
const fields=['picked','dropped','spent','ground','decay','taken','poached','inbound','outbound','transit','delivered','capacityTicks','cargoTicks','residual']
const rounds=[],csv=['variant,seed,rotation,limit,seat,player,firstCross,firstRemote,firstReturn,rcl2,rcl3,rcl4,rcl5,rcl,upgrades,homeHarvest,remoteHarvest,returned,attacks,hitsTaken,activeRooms,targetChanges,ordersToWithdraw,ticksSplit,reassigned,productive,reassignedHarvest,reassignedUpgrade,accountedDelivery,firstHit,firstChange,firstWithdraw,firstReassign,firstReuse,programSha256,gateActiveTicks,gateFirst,'+fields.join(',')]
fs.mkdirSync(dir,{recursive:true})
for(const variant of 'CDGQ')for(const seed of seeds)for(let i=0;i<3;i++){
 if(variant==='G'&&seeds.indexOf(seed)!==i)continue
 const n=variant==='Q'?3950:12000,id=[variant,seed,i,n].join('-'),input=path.join(__dirname,'results',id+'.json')
 if(preview&&!fs.existsSync(input))continue
 const r=JSON.parse(fs.readFileSync(input))
 validate(r,variant,seed,i)
 const b=z.gzipSync(JSON.stringify(r),{level:9})
 const sha=crypto.createHash('sha256').update(b).digest('hex')
 const file=id+'-'+sha.slice(0,10)+'.bin'
 fs.writeFileSync(path.join(dir,file),b)
 const splits=r.frames.filter(f=>[3000,3950,4000,6000,9000,12000].includes(f.tick)).map(({tick,scores})=>({tick,scores}))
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
   return {up,empty,cars,frames:r.frames.length-1}
 })
 rounds.push({staff,gate:r.gate,flow:r.flow,variant,seed,i,n,splits,evidence,players:r.players.map(({version,room,spawn,stats,milestones})=>({version,room,spawn,stats,milestones})),pairs:r.pairs,file,sha})
 for(const [j,p] of r.players.entries()){
  const s=p.stats,t=p.milestones,c=p.version==='V21.A'
  csv.push([variant,seed,i,n,r.rooms[p.room],c?'V21.'+variant:p.version,t.cross,t.remote,t.firstReturn,t.rcl2,t.rcl3,t.rcl4,t.rcl5,s.rcl,s.upgrades,s.harvest-s.remoteHarvest,s.remoteHarvest,s.returned,s.attacks,s.hitsTaken,Object.keys(s.rooms).length,c?s.switches:null,...(c?[s.retreats,s.partial,s.reassigned,s.reused,s.reharvest,s.reupgrade]:Array(6).fill('')),c?s.delivered:null,t.hit,t.switch,t.retreat,t.reassign,t.reuse,p.hash,c?r.gate?.ticks:null,c?r.gate?.first:null,...fields.map(k=>r.flow[j][k])].join(','))
 }
}
if(!preview){assert.equal(rounds.length,30);assert.equal(rounds.reduce((a,x)=>a+x.n,0),287550)}
for(const name of ['app.js','style.css','index.html'])if(!preview||fs.existsSync(path.join(__dirname,'web',name)))fs.copyFileSync(path.join(__dirname,'web',name),path.join(dir,name))
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({rounds})+'\n')
fs.writeFileSync(path.join(dir,'results.csv'),csv.join('\n')+'\n')
console.log(rounds.length,'audited',rounds.reduce((a,x)=>a+x.n,0),'ticks')

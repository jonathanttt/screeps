'use strict'
const assert=require('node:assert/strict')
const start=35000,stop=45000,end=70000
const checkpoints=[30000,start,stop,end]
const stock=s=>s.warehouse+s.bank+s.stored+s.carried
const at=(r,t,i)=>r.frames.find(f=>f.tick===t).scores[i]
// Two *complete* neighbouring windows. Report the time at which the second
// confirms recovery; neither a final trickle nor a single lucky load suffices.
function sustained(r,i,rate,metric='returned'){
  if(!(rate>0))return null
  let n=0
  for(let t=stop+1000;t<=end;t+=1000){
    const qty=at(r,t,i)[metric]-at(r,t-1000,i)[metric]
    n=qty*10>=rate*9000-1e-8?n+1:0
    if(n===2)return t-stop
  }
  return null
}
function summarize(r,ref,i){
  const [base,a,b,c]=checkpoints.map(t=>at(r,t,i))
  const m=r.players[i].milestones
  const delta=t=>t?t-stop:null
  const refRate=(at(ref,start,i).returned-at(ref,30000,i).returned)/5000
  const ownRate=(a.returned-base.returned)/5000
  assert.equal(a.remoteHarvest,b.remoteHarvest)
  const samples=r.frames.filter(f=>f.tick%50===0&&f.tick>start&&f.tick<=stop).map(f=>f.scores[i])
  const flows=r.frames.map(f=>f.scores[i]).filter(s=>s.tick%50===0)
  let gap=0,longest=0,empty=0
  for(const [j,s] of flows.entries()){
    if(s.tick<=10000)continue
    if(s.upgrades===flows[j-1].upgrades)gap+=50
    else gap=0
    longest=Math.max(longest,gap)
    if(!s.work)empty++
  }
  const last=r.samples.at(-1).logistics[i]
  return {
    rcl3:m.rcl3??null,rcl4:m.rcl4??null,rcl5:m.rcl5??null,under30000:Number(m.rcl5<30000),
    storageReady:m.storage??null,firstDeposit:m.savings??null,
    up35:a.upgrades,up45:b.upgrades,up70:c.upgrades,rcl70:c.rcl,
    stock35:stock(a),stock45:stock(b),stock70:stock(c),vault35:a.warehouse,vault45:b.warehouse,
    vault70:c.warehouse,pool70:c.bank+c.stored,carried70:c.carried,
    minVault:Math.min(a.warehouse,...samples.map(s=>s.warehouse)),
    harvest70:c.harvested,spent70:c.spent,build70:c.build,repair70:c.repair,
    remote70:c.remoteHarvest,returned70:c.returned,
    outageHarvest:b.harvested-a.harvested,outageUp:b.upgrades-a.upgrades,outageSpent:b.spent-a.spent,
    outageBuild:b.build-a.build,outageReturn:b.returned-a.returned,
    exposure:b.exposure,carExposure:b.carExposure,allHome:m.allHome?m.allHome-start:null,
    carsHome:m.carsHome?m.carsHome-start:null,reused:last.evac15?.reused??0,replaced:last.evac15?.replaced??0,
    restartMine:delta(m.restartMine),restartReturn:delta(m.restartReturn),
    rateBefore:ownRate,reference:refRate,recovery:sustained(r,i,refRate),ownRecovery:sustained(r,i,ownRate),
    postRate:(c.returned-at(r,65000,i).returned)/5000,emptyWorkerSamples:empty,longestGap:longest,
  }
}
function table(manifest){
  const out=[]
  for(const [seed,g] of Object.entries(manifest))for(const version of ['v14b','v15']){
    g[version].summary.forEach((d,i)=>out.push({seed,version,side:i?'SE':'NW',...d}))
  }
  return [Object.keys(out[0]).join(','),...out.map(o=>Object.values(o).join(','))].join('\n')+'\n'
}
function inventory(r){
  const rows=[]
  for(const f of r.frames)if(f.tick%500===0)for(const [i,s] of f.scores.entries()){
    const b=r.samples.find(p=>p.tick===f.tick).logistics[i].budget15
    rows.push({seed:r.seed,version:r.variant,side:i?'SE':'NW',tick:f.tick,rcl:s.rcl,
      storage:s.warehouse,spawnPool:s.bank+s.stored,carried:s.carried,totalStock:stock(s),
      harvested:s.harvested,remoteHarvest:s.remoteHarvest,returned:s.returned,upgrades:s.upgrades,
      spawned:s.spent,build:s.build,repair:s.repair,away:s.away,remoteHaulersAway:s.awayCars,
      activeUpgraderWork:s.work,exposure:s.exposure||0,phase:b?.phase??null,storageTarget:b?.target??null})
  }
  return rows
}
module.exports={summarize,sustained,table,inventory,stock,at,start,stop,end}

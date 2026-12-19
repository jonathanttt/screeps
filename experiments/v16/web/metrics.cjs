'use strict'
const assert=require('node:assert/strict')
const limit=30000
const round=x=>Math.round(x*10000)/10000
const near=([x,y],[a,b],distance)=>Math.max(Math.abs(x-a),Math.abs(y-b))<=distance
function rates(r,i,t0,t1){
  if(!t0||!t1||t1<=t0)return null
  const frames=r.frames.filter(f=>f.tick>=t0&&f.tick<=t1)
  assert.equal(frames[0].tick,t0)
  assert.equal(frames.at(-1).tick,t1)
  const a=frames[0].scores[i],b=frames.at(-1).scores[i]
  const p=r.players[i],len=t1-t0
  const perTick=k=>round((b[k]-a[k])/len)
  let samples=0,pile=0,remoteGround=0,dry=0,workers=0,spawnCars=0,noWork=0,gap=0,longest=0,last
  // All sampled means use the 50t grid only. Extra event frames would
  // otherwise overweight bursts of activity and single upgrade events.
  for(const f of frames)if(f.tick%50===0){
    const room=f.rooms[p.room],s=f.scores[i]
    if(f.tick===t0){last=s;continue}
    samples++
    for(const d of f.rooms[p.target].piles)remoteGround+=d[2]
    for(const dot of room.dots){
      const [role,x,y,energy,owner]=dot
      if(owner!==i)continue
      if(role===3&&near([x,y],r.controllers[p.room],3)){workers++;if(!energy)dry++}
      if((role===1||role===4)&&near([x,y],p.spawn,2))spawnCars++
    }
    for(const d of room.piles)if(r.coords[p.room].some(xy=>near(d,xy,1)))pile+=d[2]
    if(!s.work)noWork++
    gap=last?.upgrades===s.upgrades?gap+50:0
    longest=Math.max(longest,gap)
    last=s
  }
  const mean=n=>samples?round(n/samples):null
  return {ticks:len,harvest:perTick('harvested'),remote:perTick('remoteHarvest'),outsideGround:mean(remoteGround),haul:perTick('returned'),
    spawn:perTick('spent'),upgrade:perTick('upgrades'),build:perTick('build'),
    samples,mineGround:mean(pile),spawnCars:mean(spawnCars),station:mean(workers),
    emptyPct:workers?round(100*dry/workers):null,zeroWork:noWork,longestGap:samples+(t0%50===0?1:0)>1?longest:null}
}
function summarize(r,i){
  const m=r.players[i].milestones
  const s=r.frames.at(-1).scores[i]
  const t5=m.rcl5??null,t4=m.rcl4??null,t3=m.rcl3??null
  const t=t5??r.end
  const whole=rates(r,i,t4,t)
  const start=t4&&r.frames.find(f=>f.tick===t4).scores[i]
  // T+10k follows the V15 diagnostic's first aligned sample. Do not
  // include output earned after RCL 5 or fill in an unfinished window.
  const left=t4&&Math.ceil(t4/50)*50
  const ten=left&&left+10000<=t?rates(r,i,left,left+10000):null
  return {rcl2:m.rcl2??null,rcl3:t3,rcl4:t4,rcl5:t5,
    duration34:t4?t4-t3:null,duration45:t5?t5-t4:null,
    under30000:Number(t5!==null&&t5<limit),by30000:Number(t5!==null&&t5<=limit),
    end:r.end,endLevel:s.rcl,upgrades:s.upgrades,
    missing:t5?0:585200-s.upgrades+(s.downgradeLoss||0),
    reserved:m.reserved??null,firstReturn:m.firstReturn??null,
    required:t4&&t4<limit?round((405000-start.progress)/(limit-t4)):null,
    from3:rates(r,i,t3,t4??r.end),from4:whole,first10k:ten}
}
function report(data,seeds,variants){
  const fields=['ticks','harvest','remote','outsideGround','haul','spawn','upgrade','build','samples','mineGround','spawnCars','station','emptyPct','zeroWork','longestGap']
  const flat=(prefix,obj)=>Object.fromEntries(fields.map(k=>[prefix+k,obj?.[k]??null]))
  const rows=[]
  for(const seed of seeds)for(const [j,v] of variants.entries()){
    for(const [i,s] of data[seed][v].summary.entries()){
      const {from3,from4,first10k,...head}=s
      rows.push({seed,shortRank:j+1,variant:v,side:i?'SE':'NW',...head,...flat('from3_',from3),...flat('from4_',from4),...flat('first10k_',first10k)})
    }
  }
  return [Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n'
}
module.exports={limit,rates,summarize,report}

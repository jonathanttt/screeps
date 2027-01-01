'use strict'
// Retrospective only. Ignore a window if another player ever mined anything
// in this room or held a reservation in one of the 10 end-of-step samples.
const path=require('node:path'),assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs'),{validate}=require('../four/publish.cjs')
const studies=['masters','dividend','lifeline','landing','succession','pace']
const near=(x,y,p,r)=>Math.max(Math.abs(x-p[0]),Math.abs(y-p[1]))<=r
function at(frame,i,k,points){
  const miners=[],cars=[],rivals=[]
  for(const [id,j,x,y,role,energy]of frame.creeps){
    if(j!==k)continue
    if(i===id){
      if(role==='rm'&&points.some(p=>near(x,y,p,1)))miners.push([x,y,energy])
      if(role==='rc')cars.push([x,y])
    }else if(role==='intercept')rivals.push([x,y])
  }
  if(!miners.length)return
  const armed=rivals.length>0
  const close=miners.some(([x,y])=>rivals.some(p=>near(x,y,p,5)))
  const nearby=miners.some(([x,y])=>cars.some(p=>near(x,y,p,3)))
  return {armed,close,distant:armed&&!close,nearby,
    loaded:miners.some(p=>p[2]>=45),empty:miners.every(p=>!p[2])}
}
function window(r,i,k,n){
  const room=r.rooms[k],first=r.frames[n],last=r.frames[n+10]
  const mined=p=>(last.scores[p].rooms[room]||0)-(first.scores[p].rooms[room]||0)
  if(k===r.players[i].room||r.players.some((_,p)=>p!==i&&mined(p)>0))return
  const a={present:0,armed:0,close:0,distant:0,nearby:0,loaded:0,empty:0}
  for(let t=n+1;t<=n+10;t++){
    const f=r.frames[t]
    if(f.holders[k]!==-1)return
    const sample=at(f,i,k,r.coords[k])
    if(!sample)continue
    a.present++
    for(const [key,v] of Object.entries(sample))if(v)a[key]++
  }
  if(a.present<8)return
  return {...a,start:first.tick,mine:mined(i),room,index:k,home:r.rooms[r.players[i].room],version:r.players[i].version,
    watch:r.roles.indexOf(i),seed:r.seed,rotation:r.rotation}
}
function summary(rows){
  const totals={n:rows.length,low:0,productive:0,loaded:0,nearby:0,distant:0,armed:0,empty:0,present:0}
  for(const x of rows){
    totals.low+=x.mine<625
    totals.productive+=x.mine>=2500
    for(const k of ['loaded','nearby','distant','armed','empty','present'])totals[k]+=x[k]
  }
  return totals
}
function report(){
  const all=[],seeds=new Set()
  for(const study of studies){
    const jobs=require('./'+study+'-lock.json')
    for(const seed of new Set(jobs.map(j=>j.seed))){
      assert(!seeds.has(seed))
      seeds.add(seed)
    }
    for(const job of jobs){
      const r=read(path.join(__dirname,'results',job.id+'.json.gz'))
      validate(job,r,true)
      for(const i of r.roles)for(let k=0;k<r.rooms.length;k++)for(let n=100;n<400;n+=10){
        const a=window(r,i,k,n)
        if(a)all.push(a)
      }
    }
  }
  const low=all.filter(x=>x.mine<625)
  const groups=[all,low,all.filter(x=>x.mine>=2500),all.filter(x=>x.armed===0),
    all.filter(x=>x.distant>=5&&!x.close),all.filter(x=>x.close>=5)]
  return {maps:seeds.size,groups:groups.map(summary),low}
}
if(require.main===module){
  const data=report()
  const {low,maps,groups}=data
  const cases=low.filter(x=>x.mine===0&&x.empty===10&&x.nearby===10&&x.armed===0)
  require('./pool.cjs').saveOnce('post-summary.json',{maps,groups,cases})
  console.log(maps,groups,cases.length)
}
module.exports={at,window,report,summary}

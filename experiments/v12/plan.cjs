'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {stations}=require('../v11/plan.cjs')
const v10=require('../v10/plan.cjs')
const variants=['ground','container']
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
function edit(s,from,to){
  assert.equal(s.split(from).length,2,'V10 source drift: '+from)
  return s.replace(from,()=>to)
}
// One home depot per player. Prefer the inbound side of a measured choke,
// otherwise use an open midpoint on a shared remote route.
function site(p){
  const choke=stations(p),options=[]
  const leg=f=>p.routes[f].filter(a=>a[0]===0)
  for(const field of [2,3]){
    const path=leg(field)
    for(let i=3;i<path.length-2;i++){
      const [,x,y]=path[i],dist=([a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))
      if(Math.min(x,y,49-x,49-y)<2||dist(p.spawn)<3||dist(p.controllers[0])<=4||p.coords[0].some(q=>dist(q)<2))continue
      const throat=choke.find(h=>h.field===field)
      if(throat&&dist([throat.gate.x,throat.gate.y])===0)continue
      let walls=0
      for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++)if(p.terrain[0][a+b*50]==='1')walls++
      const shared=leg(5-field).some(([,a,b])=>dist([a,b])<=1)
      const score=(throat?100-10*dist([throat.outer.x,throat.outer.y]):0)+
        (shared?5:0)-walls-Math.abs(i-path.length/2)-(p.terrain[0][x+50*y]==='2'?3:0)
      options.push({field,x,y,score})
    }
  }
  const best=options.sort((a,b)=>b.score-a.score)[0]
  assert(best,'no accessible home station')
  const {x,y,field}=best
  return {x,y,field}
}
function prepare(seed,mode,variant){
  assert(variants.includes(variant))
  const g=v10.prepare(seed,mode,'both')
  for(const [i,m] of g.modules.entries()){
    const p=g.players[i],s=site(p)
    p.sites=[s]
    p.container=variant==='container'
    p.lines=[2,3].filter(k=>p.routes[k].some(([j,x,y])=>!j&&Math.max(Math.abs(s.x-x),Math.abs(s.y-y))<=1))
    m.plan='module.exports='+JSON.stringify(p)
    m.station=read('station.js')
    m.adaptive=edit(m.adaptive,'  trucks=hub.relay(trucks,hubs,names[0])',`  trucks=require('station').stage(trucks,P,sp.room,go)
  trucks=hub.relay(trucks,hubs.map((h,i)=>P.lines.includes(i)?null:h),names[0])`)
    m.infra=edit(m.infra,'  const target=charge||ext',`  let stationWork
  if(P.container&&!contest&&extensions.length>=7&&level>=3){
    const depot=structures.find(o=>o.structureType===STRUCTURE_CONTAINER)
    const project=sites.find(o=>o.structureType===STRUCTURE_CONTAINER)
    stationWork=project||(depot&&depot.hits<depot.hitsMax*0.68?depot:null)
    if(!depot&&!project&&!paving&&stock>=250){
      const s=P.sites[0]
      if(room.createConstructionSite(s.x,s.y,STRUCTURE_CONTAINER)===OK)building=true
    }
  }
  const target=charge||ext||stationWork`)
  }
  return g
}
module.exports={variants,site,prepare}

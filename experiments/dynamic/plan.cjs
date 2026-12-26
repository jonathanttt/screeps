'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const v10=require('../v10/plan.cjs')
const variants=['dynamic']
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
function change(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)}
function prepare(seed,mode,variant){
 assert(variants.includes(variant))
 const g=v10.prepare(seed,mode,'both')
 for(const m of g.modules){
   m.station=read('../v12/station.js')
   m.policy=read('policy.js')
   m.adaptive=change(m.adaptive,'  trucks=hub.relay(trucks,hubs,names[0])',
    "  trucks=require('policy').route(trucks,P,sp.room,go,hub,hubs)")
   m.infra=change(m.infra,'  const target=charge||ext',`  let stationWork
  const choice=Memory.station
  if(choice&&(choice.phase==='build'||choice.phase==='container')&&!contest&&extensions.length>=7&&level>=3){
    const depot=structures.find(o=>o.structureType===STRUCTURE_CONTAINER)
    const project=sites.find(o=>o.structureType===STRUCTURE_CONTAINER)
    stationWork=project||(depot&&depot.hits<depot.hitsMax*0.68?depot:null)
    if(!depot&&!project&&!paving&&stock>=250){
      const s=choice.site
      if(room.createConstructionSite(s.x,s.y,STRUCTURE_CONTAINER)===OK)building=true
    }
  }
  const target=charge||ext||stationWork`)
 }
 return g
}
module.exports={prepare,variants}

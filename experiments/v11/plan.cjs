'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const terrain=require('./terrain.cjs')
const variants=['v11','v11relay','v11staff','v11partial','v11buffer']
const read=k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8').replaceAll('\r\n','\n')
function change(s,a,b){
  assert.equal(s.split(a).length,2,'Check upstream: '+a)
  return s.replace(a,()=>b)
}
function stations(p){
  const pairs=[]
  for(const field of [2,3]){
    const h=terrain.locate(p,field)
    if(!h)continue
    // Keep the handoff on the base side of the throat itself.
    const leg=p.routes[field].filter(q=>!q[0])
    const at=i=>({x:leg[i][1],y:leg[i][2]})
    pairs.push({field,inner:at(h.index-2),outer:at(h.index-1),gate:h})
  }
  return pairs
}
function prepare(seed,mode,variant){
  assert(variants.includes(variant))
  const r=require('../v10/plan.cjs').prepare(seed,mode,'both')
  for(const [side,m] of r.modules.entries()){
    const p=r.players[side]
    m.flow=change(m.flow,"if(c.memory.role!=='c'||c.memory.field<2)return false",
      "if(c.room.name!==homeName && (c.memory.role!=='c'||c.memory.field<2))return false")
    m.flow="const homeName=require('plan').rooms[0]\n"+m.flow
    m.infra=change(m.infra,'  if(!range&&c.pos.isNearTo(pos))',`  if(pos.roomName===c.room.name&&require('flow').steer(c,pos,range,false))return
  if(!range&&c.pos.isNearTo(pos))`)
    m.dock=read('dock')
    // Independent experiment. Preserve the exact V11 baseline module bytes.
    if(variant==='v11partial')m.dock=change(m.dock,'m.idle>=6&&n>=50','m.idle>=6&&n>0')
    let a=change(m.adaptive,'    const active=local[0]',`    const dockManager=require('dock')
    const active=dockManager.select(local,team,f.bay)
    const departing=active && dockManager.monitor(active)`)
    a=change(a,'      if (t!==active && t.room.name===names[f.j]) go(t,f.bay,2)',`      if(t===active && departing)continue
      if (t!==active && t.room.name===names[f.j]) go(t,f.bay,2)`)
    a=change(a,'let free=active ?','let free=active && !departing ?')
    a=change(a,'    if (active) {','    if (active && !departing) {')
    if(variant==='v11relay'||variant==='v11buffer'){
      p.sites=stations(p)
      m.plan='module.exports='+JSON.stringify(p)
      m.relay=read(variant==='v11buffer'?'buffer':'relay')
      a=change(a,'  trucks=hub.relay(trucks,hubs,names[0])',`  const stations=P.sites
  trucks=require('relay').stage(trucks,stations,names[0],go)
  trucks=hub.relay(trucks,hubs.map((h,i)=>stations.some(s=>s.field===i)?null:h),names[0])`)
    }
    if(variant==='v11staff'){
      m.succession=read('succession')
      a=change(a,'  const next=roster.find','  let next=roster.find')
      a=change(a,'  const costOf=body',`  if(!order)next=require('succession').select(roster,crew,sp,mask,next)
  const costOf=body`)
    }
    m.adaptive=a
  }
  return r
}
module.exports={variants,prepare,stations}

'use strict'
// Screen V9's planned outbound home legs. This is not a replay of actual
// traffic: later roads, extensions, different unloading bays and creeps
// may change the route. Coordinates are room-local, positive y is south.
const {board,makePlan}=require('../v9/grid.cjs')
const {station:original}=require('../v10/hub.js')
const fixed=[41019,59366,11989,57649]
const sample=Array.from({length:24},(_,i)=>73001+i)
const id=(x,y)=>x+50*y
function measure(plan,field){
  const leg=plan.routes[field].filter(p=>p[0]===0)
  if(leg.length<9)return []
  const walk=Uint8Array.from(plan.terrain[0],(v,i)=>
    Number(v!=='1' && i%50>0 && i%50<49 && i>=50 && i<2450))
  for(const p of [...plan.coords[0],plan.controllers[0]])walk[id(...p)]=0
  // Measure alternate paths between spawn and the SAME inland gate cell.
  // Equal weights count steps only. No diagonal corner restrictions in Screeps.
  const start=id(...plan.spawn),[,gx,gy]=leg.at(-2),end=id(gx,gy)
  const depth=new Int16Array(2500),queue=new Uint16Array(2500)
  function shortest(block){
    depth.fill(-1)
    let n=1
    queue[0]=start;depth[start]=0
    for(let j=0;j<n;j++){
      const k=queue[j]
      if(k===end)return depth[k]
      for(const d of [-51,-50,-49,-1,1,49,50,51]){
        const v=k+d
        if(!walk[v]||v===block||depth[v]!==-1)continue
        depth[v]=depth[k]+1;queue[n++]=v
      }
    }
    return null
  }
  const base=shortest(-1)
  if(base===null)return []
  const out=[]
  for(let i=4;i<leg.length-4;i++){
    const [,x,y]=leg[i],k=id(x,y)
    if(x<3||x>46||y<3||y>46||!walk[k])continue
    const [,a,b]=leg[i-2],[,c,d]=leg[i+2]
    const dx=Math.sign(c-a),dy=Math.sign(d-b)
    if(!dx&&!dy)continue
    // Perpendicular contiguous tile count, capped at 3 on either side.
    // The detour test guards against misleading diagonal cross-sections.
    let width=1
    for(const side of [-1,1])for(let l=1;l<=3;l++){
      if(!walk[id(x-side*dy*l,y+side*dx*l)])break
      width++
    }
    const alt=shortest(k),detour=alt===null?null:alt-base
    out.push({x,y,dx,dy,width,detour,index:i,base})
  }
  // Prefer true cut vertices, then longest detour, narrowest and most central.
  return out.sort((a,b)=>(b.detour??2500)-(a.detour??2500)||a.width-b.width||
    Math.abs(a.index-leg.length/2)-Math.abs(b.index-leg.length/2))
}
function locate(plan,field){
  const best=measure(plan,field)[0]
  return best&&(best.detour===null||best.detour>0)?best:null
}
function analyze(seed){
  const w=board(seed)
  return [0,1].flatMap(side=>{
    const plan=makePlan(w,side,'open')
    return [2,3].map(field=>{
      const leg=plan.routes[field].filter(p=>p[0]===0)
      const [room,x,y]=plan.fieldGates[field][0]
      return {seed,side:side?'East':'West',room,field,gate:{x,y},tiles:leg.length,
        hub:original(leg,plan.terrain[0]),station:locate(plan,field)}
    })
  })
}
function screen(seeds=[...fixed,...sample]){
  const rows=[],rejected=[]
  for(const seed of seeds){
    try{rows.push(...analyze(seed))}
    catch(e){rejected.push({seed,error:e.message})}
  }
  return {rows,rejected}
}
module.exports={fixed,sample,analyze,measure,locate,screen}
if(require.main===module){
  const args=process.argv.slice(2).map(Number)
  console.log(JSON.stringify(screen(args.length?args:undefined),null,2))
}

'use strict'
// Spawn placement before tick one. This function receives only a home-room
// view, not world, seed, rotation, rival positions or remote source data.
const assert=require('node:assert/strict')
const xy=i=>[i%50,Math.floor(i/50)]
const tile=([x,y])=>x+50*y
const range=([x,y],[a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))
const ring=[-51,-50,-49,-1,1,49,50,51]
function select({terrain,sources,controller,occupied=[]},fallback){
  assert(terrain.length===2500&&sources.length)
  const blocked=new Set([...sources,controller,...occupied].map(tile))
  const pass=i=>i>50&&i<2449&&i%50!==0&&i%50!==49&&terrain[i]!=='1'&&!blocked.has(i)
  const around=(i,r)=>{
    const [x,y]=xy(i),out=[]
    for(let j=Math.max(1,y-r);j<=Math.min(48,y+r);j++)
      for(let k=Math.max(1,x-r);k<=Math.min(48,x+r);k++)
        if(pass(k+50*j)&&k+50*j!==i)out.push(k+50*j)
    return out
  }
  const exits=[[],[],[],[]]
  for(let p=1;p<49;p++)for(const [edge,k] of [p,50*p+49,2450+p,50*p].entries())
    if(terrain[k]!=='1')exits[edge].push(k+[50,-1,-50,1][edge])
  function assess(start){
    const costs=new Uint16Array(2500).fill(65535),queue=[[start]]
    costs[start]=0
    for(let d=0;d<queue.length;d++)for(const i of queue[d]||[]){
      if(costs[i]!==d)continue
      for(const offset of ring){
        const k=i+offset
        if(!pass(k))continue
        const value=d+(terrain[k]==='2'?5:1)
        if(value>=costs[k])continue
        costs[k]=value
        ;(queue[value]||=[]).push(k)
      }
    }
    const min=sites=>sites.reduce((a,i)=>Math.min(a,costs[i]),65535)
    const mines=sources.map(p=>min(around(tile(p),1))).sort((a,b)=>a-b)
    const upgrade=min(around(tile(controller),3))
    const gates=exits.filter(a=>a.length).map(min)
    return {mines,upgrade,gates}
  }
  const candidates=[]
  for(const source of sources)for(const i of around(tile(source),2)){
    const pos=xy(i)
    if(terrain[i]!=='0'||range(pos,source)!==2||sources.some(s=>range(pos,s)<2)||
      Math.min(...pos,49-pos[0],49-pos[1])<4||range(pos,controller)<5)continue
    const first=around(i,1),second=around(i,2)
    if(first.length<7||second.length<18)continue
    const direct=first.filter(k=>terrain[k]==='0'&&range(xy(k),source)===1).length
    if(!direct)continue
    const plan=assess(i)
    if([...plan.mines,plan.upgrade,...plan.gates].includes(65535))continue
    // Compare access to other local mines, the upgrade ring and available
    // borders. Prefer two plain handoff tiles and space for extensions.
    const gate=plan.gates.reduce((n,v)=>n+v,0)/Math.max(1,plan.gates.length)
    const cost=plan.mines.reduce((n,v)=>n+v,0)+plan.upgrade+gate+
      (24-second.length)+2*(8-first.length)+3*Math.max(0,2-direct)
    candidates.push({pos,direct,cost,...plan})
  }
  const best=candidates.sort((a,b)=>a.cost-b.cost||tile(a.pos)-tile(b.pos))[0]
  return {count:candidates.length,original:{pos:fallback,...assess(tile(fallback))},best:best||null}
}
function place(r,seat){
  const w=r.world,h=r.players[seat].room,terrain=w.terrain[h]
  const view={sources:w.coords[h],controller:w.controllers[h],terrain,occupied:[xy(terrain.lastIndexOf('0',2448))]}
  const site=select(view,r.players[seat].spawn)
  const pos=site.best?.pos||site.original.pos
  r.players[seat].spawn=pos.slice()
  w.spawns[seat]=pos.slice()
  return site
}
module.exports={select,place}

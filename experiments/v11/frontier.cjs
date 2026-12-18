'use strict'
// Research-only frontier policy. It consumes observations supplied by a scout,
// never another player's private inventory, replay score or future position.
const {board}=require('../v9/grid.cjs')
const C=require('@screeps/common/lib/constants')
const {flood}=require('../v10/flow')
function neighbours(i){
 return [i-1,i+1,i-3,i+3].filter(j=>j>=0&&j<9&&Math.abs(i%3-j%3)+Math.abs((i/3|0)-(j/3|0))===1)
}
function estimate({steps,rate,wait=0,capacity=150,truckCost=300,minerCost=300,
     roadPerTick=0,claimPerTick=0,interference=0}){
 // steps must describe the full round-trip path in one direction, including
 // upstream transport. Splitting a route does not make its upstream work free.
 const cycle=2*steps+wait+2
 const trucks=Math.ceil(rate*cycle/capacity)
 const cost=(trucks*truckCost+minerCost)/C.CREEP_LIFE_TIME+roadPerTick+claimPerTick
 return {trucks,cycle,cost,startup:trucks*truckCost+minerCost,net:rate*(1-interference)-cost}
}
function frontier(network){
 const next=[]
 for(const [via,n] of network)if(n.active)
   for(const room of neighbours(via))if(!network.has(room))next.push({via,room})
 return next
}
function decide(network,intel,budget){
 const candidates=frontier(network).map(e=>{
   const obs=intel.find(o=>o.via===e.via&&o.room===e.room)
   if(!obs||!Number.isFinite(obs.age)||obs.age>500)return {...e,action:'scout'}
   if(obs.denied)return {...e,action:'avoid'}
   const score=estimate({...obs,steps:network.get(e.via).steps+obs.steps})
   const ok=obs.steps>0&&obs.rate>0&&score.net>0&&score.trucks<=budget.trucks&&obs.rate<=network.get(e.via).spare&&
     budget.energy>=budget.reserve+score.startup
   return {...e,...score,action:ok?'pilot':'hold'}
 })
 return candidates.sort((a,b)=>(b.action==='pilot')-(a.action==='pilot')||(b.net||0)-(a.net||0))
}
function observe(network,room,{returned,spawn,roads,claim,blocked=false}){
 const n=network.get(room)
 if(!n||n.parent==null)throw Error('Expected a branch')
 // One observation covers 500 ticks. Use net flow attributed to this leg.
 const net=returned-spawn-roads-claim
 n.good=net>0&&!blocked?(n.good||0)+1:0
 n.weak=net<=0?(n.weak||0)+1:0
 if(blocked||n.weak>=2){
   const closed=new Set([room])
   for(let i=0;i<network.size;i++)for(const [k,v] of network)if(closed.has(v.parent))closed.add(k)
   for(const k of closed)network.delete(k)
   return {action:'recall',rooms:[...closed]}
 }
 if(n.good>=2)n.active=true
 return {action:n.active?'supply':'pilot',net}
}
// Static demonstration. Weight terrain like V9, compute the cheapest loading
// tile from the existing relay across ONE boundary. Results are route costs,
// not replayed trips or observed production.
function routes(world,room,from,next){
 if(!neighbours(room).includes(next))throw Error('non-adjacent')
 function costs(j){
   const c=Uint8Array.from(world.terrain[j],(v,i)=>i%50&&i%50!==49&&i>=50&&i<2450&&v!=='1'?(v==='2'?5:1):0)
   for(const [x,y] of [...world.coords[j],world.controllers[j]])c[x+50*y]=0
   return c
 }
 const home=costs(room),away=costs(next),a=flood(home,[from[0]+50*from[1]])
 const d=next-room,edge=(i,v)=>d===1||d===-1?v+50*i:i+50*v
 const first=d>0?48:1,last=49-first
 return world.coords[next].map(([x,y],mine)=>{
   const loads=[]
   for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++)if(away[u+50*v])loads.push(u+50*v)
   const b=flood(away,loads)
   const gates=world.exits.map(exit=>{
     const i=edge(exit,first),j=edge(exit,last)
     if(a[i]===65535||b[j]===65535)return null
     return {mine,exit,weightedCost:a[i]-home[from[0]+50*from[1]]+home[i]+2+b[j]}
   }).filter(Boolean)
   return gates.sort((l,r)=>l.weightedCost-r.weightedCost)[0]||null
 })
}
module.exports={neighbours,estimate,frontier,decide,observe,routes}
if(require.main===module){
 const w=board(41019)
 for(const next of neighbours(0))console.log(w.rooms[next],routes(w,0,w.spawns[0],next))
}

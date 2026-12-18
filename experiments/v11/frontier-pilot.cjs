'use strict'
// Static route study + synthetic 500-tick observations, NOT an engine replay.
const {board}=require('../v9/grid.cjs')
const {flood}=require('../v10/flow')
const {neighbours,routes,decide,observe}=require('./frontier.cjs')
const defaults={energy:9000,reserve:1000,trucks:24,throughput:12,rate:5,
  wait:8,capacity:150,truckCost:300,minerCost:300,roadPerTick:0.2,
  claimPerTick:0,interference:0.1}

// Resolve the arrival cell from routes() to a reachable loading tile, rather
// than beginning the next leg from the source itself (an unwalkable tile).
function loadingTile(w,via,room,route){
  const d=room-via,g=route.exit,k=d>0?1:48
  const entry=Math.abs(d)===1?k+50*g:g+50*k
  const cost=Uint8Array.from(w.terrain[room],(v,i)=>
    i%50&&i%50!==49&&i>=50&&i<2450&&v!=='1'?(v==='2'?5:1):0)
  for(const [x,y] of [...w.coords[room],w.controllers[room]])cost[x+50*y]=0
  const [x,y]=w.coords[room][route.mine]
  let best=65535,choice
  for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
    const cell=a+50*b
    if(!cost[cell])continue
    const score=flood(cost,[cell])[entry]
    if(score<best){best=score;choice=[a,b]}
  }
  if(!choice)throw Error('No reachable loading tile')
  return choice
}
function pilot(seed=41019,overrides={}){
  const w=board(seed),p={...defaults,...overrides}
  const network=new Map([[0,{active:true,steps:0,spare:p.throughput,from:w.spawns[0]}]])
  const budget={energy:p.energy,reserve:p.reserve,trucks:p.trucks}
  const result={seed,model:'V9 static terrain, synthetic observations; no engine',
    assumptions:p,legs:[],windows:[]}
  // Deliberately study depth first. Only the newest active scout supplies
  // fresh intel; alternatives on older nodes remain scout requests.
  let via=0,t=0
  for(let ring=1;ring<=2;ring++){
    const parent=network.get(via),intel=[]
    for(const room of neighbours(via)){
      if(network.has(room))continue
      const route=routes(w,via,parent.from,room).filter(Boolean)
        .sort((a,b)=>a.weightedCost-b.weightedCost)[0]
      if(route)intel.push({...p,age:0,via,room,route,steps:route.weightedCost})
    }
    intel.sort((a,b)=>a.steps-b.steps)
    const candidate=decide(network,intel,budget).filter(o=>o.action==='pilot')
      .sort((a,b)=>b.net-a.net||intel.findIndex(e=>e.room===a.room)-intel.findIndex(e=>e.room===b.room))[0]
    if(!candidate)break
    const {room,trucks,startup,cost,net}=candidate
    const {route,steps}=intel.find(o=>o.room===room)
    const from=loadingTile(w,via,room,route)
    const total=parent.steps+steps
    budget.trucks-=trucks;budget.energy-=startup
    // Spare is the remaining capacity for the entire upstream chain.
    for(const n of network.values())n.spare-=p.rate
    network.set(room,{active:false,parent:via,steps:total,spare:parent.spare,from})
    const leg={ring,via,room,name:w.rooms[room],from:parent.from,loading:from,
      ...route,total,trucks,startup,net}
    result.legs.push(leg)
    // Startup is checked against cash. For income use amortized life-cycle
    // cost per window. No double deduction of upfront purchases from income.
    const window={returned:500*p.rate*(1-p.interference),roads:500*p.roadPerTick,
      claim:500*p.claimPerTick,spawn:500*(cost-p.roadPerTick-p.claimPerTick)}
    for(let i=0;i<2;i++)result.windows.push({tick:t+=500,room,...window,
      ...observe(network,room,window)})
    via=room
  }
  // Stress the first branch. Its closure must withdraw every dependent room.
  // These windows isolate that branch's own income, excluding child traffic.
  if(result.legs.length){
    const {room}=result.legs[0]
    const {spawn,roads,claim}=result.windows[0]
    const weak={returned:0,spawn,roads,claim}
    for(let i=0;i<2;i++)result.windows.push({tick:t+=500,room,...weak,
      ...observe(network,room,weak)})
  }
  result.remaining=[...network.keys()]
  return result
}
module.exports={pilot,loadingTile}
if(require.main===module)console.log(JSON.stringify(pilot(Number(process.argv[2]||41019)),null,2))

'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const V8=require('../v8/world.cjs')
const rooms=Array.from({length:9},(_,i)=>'W'+(3-i%3)+'N'+(3-Math.floor(i/3)))
const coord=k=>[k%50,Math.floor(k/50)]
const index=([x,y])=>x+50*y
const mirror=([x,y])=>[49-x,49-y]
function edge(side,p,n=0){
  if(side===1)return [49-n,p]
  if(side===-1)return [n,p]
  return side===3?[p,49-n]:[p,n]
}
function adjacent(i){
  return [1,-1,3,-3].filter(d=>i+d>=0&&i+d<9&&Math.abs(d)!==1||Math.abs(d)===1&&Math.floor((i+d)/3)===Math.floor(i/3))
}
function board(seed){
  const initial=V8.generate(seed),home=V8.plan(initial,'rush')
  const terrain=[],coords=[],controllers=[]
  const exits=[]
  for(const y of [6+seed%11,Math.floor(seed/11)%10+30])for(let a=0;a<5;a++)
    exits.push(y+a)
  // Symmetric border gates and matching landings on the opposite side.
  exits.splice(5,5,...exits.slice(0,5).map(a=>49-a).reverse())
  for(let i=0;i<8;i++){
    const src=i?V8.generate(seed+'-room-'+i):initial
    const map=src.terrain[0].split('')
    for(let j=0;j<50;j++)for(const d of [1,-1,3,-3])map[index(edge(d,j))]='1'
    const landmarks=new Set([...src.coords[0],src.controllers[0]].map(index))
    for(const d of adjacent(i))for(const group of [exits.slice(0,5),exits.slice(5)]){
      // A new rim can end in an isolated pocket of rock. Extend one lane
      // to the closest original walkable tile, preserving every landmark.
      let tunnel
      for(const y of group){
        for(let n=0;n<=3;n++)map[index(edge(d,y,n))]='0'
        const path=[]
        for(let n=1;n<=48;n++){
          const k=index(edge(d,y,n))
          if(landmarks.has(k))break
          if(src.terrain[0][k]!=='1'){
            if(!tunnel||path.length<tunnel.length)tunnel=path
            break
          }
          if(n>3)path.push(k)
        }
      }
      assert(tunnel,'isolated exit '+seed+' / '+i+' / '+d)
      for(const k of tunnel)map[k]='0'
    }
    terrain.push(map.join(''));coords.push(src.coords[0]);controllers.push(src.controllers[0])
  }
  terrain.push([...terrain[0]].reverse().join(''))
  coords.push(coords[0].map(mirror));controllers.push(mirror(controllers[0]))
  return {seed,rooms,exits,terrain,controllers,coords,spawns:[home.spawn,mirror(home.spawn)]}
}
// Bucketed shortest paths. Represent the border transition as a single
// directed move onto the edge, then a second move one square inland.
function search(w,from,spawn,allowed){
  const start=from*2500+index(spawn)
  const costs=new Int32Array(22500).fill(1e7),prev=new Int32Array(22500).fill(-1)
  const todo=[[start]], gates=new Map()
  costs[start]=0
  const add=(src,j,x,y,value,g)=>{
    if(!x||!y||x>=49||y>=49)return
    const v=w.terrain[j][50*y+x]
    if(v==='1')return
    const t=j*2500+y*50+x,price=value+(v==='2'?5:1)
    if(price>=costs[t])return
    costs[t]=price;prev[t]=src
    if(g)gates.set(t,g);else gates.delete(t)
    ;(todo[price]??=[]).push(t)
  }
  for(let price=0;price<todo.length;price++)for(const t of todo[price]||[]){
    if(costs[t]!==price)continue
    const j=Math.floor(t/2500),[x,y]=coord(t%2500)
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)add(t,j,x+dx,y+dy,price)
    if(x>1&&x<48&&y>1&&y<48)continue
    for(const d of adjacent(j)){
      if(!allowed.includes(j+d))continue
      const p=Math.abs(d)===1?y:x
      if(!w.exits.includes(p)||index(edge(d,p,1))!==t%2500)continue
      add(t,j+d,...edge(-d,p,1),price+1,[rooms[j],...edge(d,p),rooms[j+d],...edge(-d,p)])
    }
  }
  return (room,point,radius=1)=>{
    let t=-1
    for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++){
      const k=room*2500+index(point)+x+y*50
      if(t<0||costs[k]<costs[t])t=k
    }
    assert(costs[t]<1e7,'unreachable '+w.seed+' / '+room+' / '+point)
    const price=costs[t],cells=[],doors=[]
    while(t>=0){
      cells.push([Math.floor(t/2500),...coord(t%2500)])
      const g=gates.get(t)
      if(g){
        doors.push(g)
        cells.push([rooms.indexOf(g[3]),g[4],g[5]],[rooms.indexOf(g[0]),g[1],g[2]])
      }
      t=prev[t]
    }
    return {price,cells:cells.reverse(),doors:doors.reverse()}
  }
}
function makePlan(w,i,mode){
  const home=i?8:0,spawn=w.spawns[i],candidates=adjacent(home).map(d=>home+d)
  const near=search(w,home,spawn,[home])
  const local=w.coords[home].map(a=>near(home,a))
  const options=[]
  for(const via of candidates){
    const find=search(w,home,spawn,[home,via,4])
    for(const room of [via,4]){
      const paths=w.coords[room].map(pt=>find(room,pt))
      const steps=paths.map(a=>a.cells.length-1-a.doors.length)
      const score=paths[0].price+paths[1].price+0.35*Math.max(...paths.map(a=>a.price))+0.25*find(room,w.controllers[room]).price
      options.push({via,room,paths,steps,score:Math.round(score*100)/100})
    }
  }
  options.sort((a,b)=>a.score-b.score)
  const choice=options.find(a=>mode==='open'||a.room===4)
  const target=choice.room,order=[home,target]
  if(target===4)order.push(choice.via)
  const paths=local.concat(choice.paths,near(home,w.controllers[home],3))
  const fieldGates=paths.map(a=>a.doors)
  const routes=paths.map(a=>a.cells.map(([j,x,y])=>[order.indexOf(j),x,y]))
  assert(routes.every(r=>r.every(a=>a[0]>=0)))
  const costs=paths.map(a=>a.price),gates=fieldGates[costs[2]<=costs[3]?2:3]
  const routeRooms=order.map(j=>rooms[j])
  return {seed:w.seed,spawn,rooms:routeRooms.slice(0,2),routeRooms,target,mode,fieldGates,gates,
    gate:gates[0][1]===0||gates[0][1]===49?gates[0][2]:gates[0][1],edge:gates[0][1],
    options:options.filter((a,i)=>options.findIndex(b=>b.room===a.room)===i).map(({room,score,steps})=>({room,score,steps})),
    coords:order.map(j=>w.coords[j]),controllers:order.map(j=>w.controllers[j]),terrain:order.map(j=>w.terrain[j]),
    exits:w.exits,costs,steps:routes.map((r,k)=>r.length-1-fieldGates[k].length),routes,
    pair:false,remoteSources:2,fleet:1,pioneer:true,upgraders:14,site:'rush'}
}
function prepare(seed,mode=seed===require('./seeds.json')[3]?'open':'center'){
  const world=board(seed),players=[0,1].map(i=>makePlan(world,i,mode))
  const common={main:"module.exports.loop=require('adaptive').loop"}
  // Match the byte stream sent to the engine on Windows for the recorded
  // games: LF within each module, CRLF on the terminating line.
  for(const k of ['adaptive','infra','scout','transit']){
    const source=fs.readFileSync(path.join(__dirname,'ai',k+'.js'),'utf8')
    common[k]=source.replaceAll('\r\n','\n').trimEnd()+'\r\n'
  }
  return {world,players,modules:players.map(p=>({...common,plan:'module.exports='+JSON.stringify(p)}))}
}
module.exports={board,makePlan,prepare,rooms}

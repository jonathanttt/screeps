'use strict'
// Anonymous geometric data in, distances and aggregate coverage out.
// This module does not contact a game server or execute Screeps intents.
const layouts=['diagonal','spine','bridges']
const costPerPlainRoad=300
const id=([x,y])=>x+','+y
const adjacent=([x,y],[a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))===1
const square=n=>Array.from({length:(2*n+1)**2},(_,i)=>[i%(2*n+1)-n,Math.floor(i/(2*n+1))-n])
const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null

// All three designs use the same extension ordering. The template changes
// which tiles are available, so extension positions can legitimately differ.
function fixture(kind,count=50){
  if(!layouts.includes(kind)||!Number.isInteger(count)||count<1||count>50)throw Error('Invalid layout')
  const storage=[0,-1],roads=[],candidates=[]
  for(const p of square(5)){
    const [x,y]=p
    const lattice=Math.abs(x)<=4&&Math.abs(y)<=4&&((x+y-2)%4===0||(x-y-2)%4===0)
    const spine=(y%3===0&&x>=-4&&x<=3)||(x===3&&(y===-2||y===-1))||(x===-4&&(y===1||y===2))
    const corner=(x===3&&(y===-3||y===0))||(x===-4&&(y===0||y===3))
    const bridges=(spine&&!corner)||(x===-1&&(y===-2||y===-1))||(x===1&&(y===1||y===2))
    if(({diagonal:lattice,spine,bridges})[kind])roads.push(p)
    else if(id(p)!==id(storage))candidates.push(p)
  }
  const degree=p=>roads.filter(r=>adjacent(p,r)).length
  const distance=([x,y])=>Math.max(Math.abs(x-storage[0]),Math.abs(y-storage[1]))
  const extensions=candidates.filter(p=>degree(p)>0).sort((a,b)=>
    distance(a)-distance(b)||degree(b)-degree(a)||a[1]-b[1]||a[0]-b[0]).slice(0,count)
  if(extensions.length!==count||roads.length!==28)throw Error('Unequal budget')
  return {storage,roads,extensions,floor:square(6)}
}

// Multi-source BFS. A starting tile touches Storage and a destination
// touches an extension. A tile touching both requires zero moves.
function graph(model,plain=false){
  const {storage,roads,extensions}=model
  const obstacles=new Set([storage,...extensions].map(id))
  const nodes=(plain?model.floor:roads).filter(p=>!obstacles.has(id(p)))
  const neighbors=p=>nodes.flatMap((q,j)=>adjacent(p,q)?[j]:[])
  const starts=neighbors(storage)
  const targets=extensions.map(neighbors)
  const edges=nodes.map(neighbors)
  const tiles=new Map(nodes.map((p,i)=>[id(p),i]))
  function search(blocked=-1){
    const off=blocked===-1?-1:tiles.get(id(roads[blocked]))
    if(off===undefined)throw Error('Road outside transport graph')
    const q=starts.filter(j=>j!==off)
    const dist=new Int32Array(nodes.length).fill(-1)
    for(const j of q)dist[j]=0
    for(let a=0;a<q.length;a++){
      const j=q[a]
      for(const k of edges[j])if(k!==off&&dist[k]===-1){
        dist[k]=dist[j]+1
        q.push(k)
      }
    }
    const costs=targets.map(t=>{
      let best=Infinity
      for(const k of t)if(dist[k]>=0)best=Math.min(best,dist[k])
      return best===Infinity?null:best
    })
    const reached=costs.filter(d=>d!==null)
    return {blocked,costs,served:reached.length,steps:mean(reached),longest:reached.length?Math.max(...reached):null,
      reachableRoads:roads.filter(p=>dist[tiles.get(id(p))]>=0).length}
  }
  return {search,starts:starts.length}
}
function analyze(model,plain=false){
  const {extensions,roads}=model
  const {search,starts}=graph(model,plain)
  const open=search()
  const failures=roads.map((_,k)=>search(k))
  const worst=failures.slice().sort((a,b)=>a.served-b.served||b.steps-a.steps||a.blocked-b.blocked)[0]
  const degree=extensions.map(e=>roads.filter(r=>adjacent(e,r)).length)
  const maxService=Math.max(0,...roads.map(r=>extensions.filter(e=>adjacent(e,r)).length))
  const critical=failures.filter(r=>r.served<open.served).length
  return {open,failures,worst,critical,degree,maxService,starts}
}
function row(kind,count,plain){
  const model=fixture(kind,count)
  const a=analyze(model,plain)
  return {kind,extensions:count,mode:plain?'plain':'road',roads:model.roads.length,
    roadCost:model.roads.length*costPerPlainRoad,starts:a.starts,adjacent3:a.degree.filter(n=>n>=3).length,
    maxService:a.maxService,served:a.open.served,steps:Number(a.open.steps.toFixed(2)),longest:a.open.longest,
    worstServed:a.worst.served,critical:a.critical}
}
if(typeof module!=='undefined'){
  module.exports={fixture,adjacent,graph,analyze,layouts,row,costPerPlainRoad}
  if(require.main===module){
    const rows=[]
    for(const n of [20,30,40,50])for(const plain of [false,true])for(const kind of layouts)rows.push(row(kind,n,plain))
    console.log([Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n'))
  }
}

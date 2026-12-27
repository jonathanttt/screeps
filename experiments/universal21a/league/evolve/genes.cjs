'use strict'
const assert=require('node:assert/strict')
const genes={raid:[0,1],focus:[0,1],cut:[0,1],techWork:[22,40],techFeed:[8,32],techReserve:[1,6]}
const first=[
  {name:'Raider',raid:1,focus:.95,cut:.35,techWork:26,techFeed:10,techReserve:5},
  {name:'Climb',raid:.35,focus:.5,cut:.9,techWork:40,techFeed:31,techReserve:1},
  {name:'Both',raid:.82,focus:.8,cut:.65,techWork:35,techFeed:20,techReserve:3}
]
function score(sides){
  const metrics={score:.4,upgrades:.4,delivered:.1,denied:.1}
  return sides.map(s=>Object.entries(metrics).reduce((z,[k,w])=>{
    const total=sides.reduce((n,a)=>n+a[k],0)
    return z+w*(total>0?s[k]/total:1/sides.length)
  },0))
}
function select(games){
  assert.equal(games.length,4)
  const points=games.map(g=>score(g.sides))
  const versions=games[0].sides.map(x=>x.version)
  const table=versions.map((version,k)=>{
    const rows=games.map(g=>g.sides[k])
    assert(rows.every(x=>x.version===version))
    assert.deepEqual(rows.map(x=>x.seat).sort(),[0,1,2,3])
    const fitness=points.reduce((sum,row)=>sum+row[k],0)/4
    const result={version,fitness,wins:games.filter(g=>g.sides.every((s,i)=>k===i||s.score<g.sides[k].score)).length}
    for(const key of ['score','upgrades','delivered','denied','military','losses','tail','rcl3','rcl4']){
      result[key]=rows.every(r=>Number.isFinite(r[key]))?rows.reduce((t,r)=>t+r[key],0)/4:null
    }
    return result
  }).sort((a,b)=>b.fitness-a.fitness||b.score-a.score)
  return table
}
function breed(gen,group,table,seed){
  const [a,b]=table.filter(r=>r.version!=='E').map(r=>group.find(g=>g.name===r.version))
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const spawn=(name,offset)=>{
    const c={name}
    for(const [key,[min,max]] of Object.entries(genes)){
      const r=random(),base=r<.4?a[key]:r<.8?b[key]:(a[key]+b[key])/2
      const variation=random()<.45?(random()-.5)*.45:0
      const x=Math.min(max,Math.max(min,base+(max-min)*(variation+(offset[key]||0))))
      c[key]=max===1?Math.round(100*x)/100:Math.round(x)
    }
    return c
  }
  const children=[{...a},spawn('Cross'+gen,{}),spawn('Push'+gen,{raid:.15,techWork:.12,techFeed:.08,techReserve:-.12})]
  const key=o=>Object.keys(genes).map(k=>o[k]).join('/')
  for(let i=1;i<3;i++)while(children.slice(0,i).some(c=>key(c)===key(children[i]))){
    children[i].focus=(Math.round(children[i].focus*100)+13)%101/100
  }
  return children
}
module.exports={first,score,select,breed,genes}

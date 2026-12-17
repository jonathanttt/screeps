'use strict'
const fs=require('node:fs')
process.chdir(__dirname)
const m2=require('../v5/plans.json').find(r=>r.id==='m2').plan
const plans=[{id:'m2',strategy:'m2',plan:m2}]
function test(strategy,id,change,parents=[]){
  plans.push({id,strategy,parents,plan:{...m2,...change}})
}
const investments=[{}, {rush:1}, {rush:2}, {rush:3}, {loadFirst:50}, {loadFirst:50,rush:1}, {tiny:true,rush:2}, {tiny:true,rush:3}]
investments.forEach((p,i)=>test('invest','i'+(i+1),{early:true,...p}))
const helpers=[
  ['u10',500,610,1,1,48,0,1],['u10',1420,1900,2,2,48,0,0],['u10',1640,1900,3,3,48,0,1],['u10',1640,1900,3,3,48,1,1],
  ['u10',1730,2030,6,3,32,1,0],['u10',1720,2130,1,3,48,0,1],['u0',380,455,1,1,48,0,1],['u0',380,455,1,1,48,1,1]
]
helpers.forEach(([assistJob,assistAt,assistEnd,assistDry,assistTrips,assistLoad,spawn,first],i)=>test('assist','a'+(i+1),
  {assistJob,assistAt,assistEnd,assistDry,assistTrips,assistLoad,assistSpawn:!!spawn,assistPriority:!!first}))
const routes=[
 [1,2,550,0],[3,1,550,0],[5,0,550,0],[7,2,550,0],
 [4,2,1350,0],[5,2,550,2],[7,3,600,1],[9,3,620,2]
]
routes.forEach(([routeGap,maxExtra,routeFrom,spawnQuota],i)=>test('main','d'+(i+1),{routeGap,maxExtra,routeFrom,spawnQuota}))
// Selection reads only completed local engine runs for the exact plans below.
const select=prefix=>{
  const results=plans.filter(r=>r.id.startsWith(prefix)).map(row=>{
    const data=JSON.parse(fs.readFileSync('results/'+row.id+'.json','utf8'))
    const hash=require('node:crypto').createHash('sha256').update(JSON.stringify(require('./modules.cjs')(row))).digest('hex')
    if(data.hash!==hash || data.firstError || !data.milestones.rcl3)throw Error(row.id+' needs a fresh run')
    return {...row,time:data.milestones.rcl3,score:data.checkpoints[2000].upgrades}
  })
  return results.sort((a,b)=>a.time-b.time||b.score-a.score||a.id.localeCompare(b.id))
}
const changes=r=>Object.fromEntries(Object.entries(r.plan).filter(([k,v])=>JSON.stringify(m2[k])!==JSON.stringify(v)))
const stage=process.argv[2]||'base'
if(!['base','mix','full'].includes(stage))throw Error('Expected base, mix or full')
if(['mix','full'].includes(stage)){
  const [invest,assist,dispatch]=['i','a','d'].map(key=>select(key).slice(0,2))
  let n=0
  for(const i of invest)for(const a of assist)for(const d of dispatch)
    test('main','c'+(++n),{...changes(i),...changes(a),...changes(d)},[i.id,a.id,d.id])
  console.log('Mix:',[...invest,...assist,...dispatch].map(r=>r.id).join(' '))
}
if(stage==='full'){
  // Measure the marginal effect of each feature around the strongest mix.
  const best=select('c')[0]
  const [i,a,d]=best.parents.map(id=>plans.find(r=>r.id===id))
  const pair=(id,x,y)=>test('main',id,{...changes(x),...changes(y)},[x.id,y.id])
  pair('f1',i,a)
  pair('f2',i,d)
  pair('f3',a,d)
  // Vary dispatch frequency, early purchasing, and return policy for helpers.
  const nearby=[
    {routeGap:2,maxExtra:3,routeFrom:700,spawnQuota:0},
    {assistSpawn:true,assistPriority:false,assistLoad:40},
    {routeGap:4,maxExtra:2,routeFrom:800,spawnQuota:1,quotaAt:1400},
    {routeGap:2,maxExtra:2,routeFrom:500,spawnQuota:2,quotaAt:1550,assistDry:2},
    {routeGap:4,maxExtra:1,routeFrom:1200,spawnQuota:0,loadFirst:50,rush:3}
  ]
  nearby.forEach((opts,k)=>test('main','f'+(k+4),{...changes(best),...opts},[best.id]))
  console.log('Refining',best.id)
}
if(new Set(plans.map(p=>JSON.stringify(p.plan))).size!==plans.length)throw Error('Duplicate plan')
fs.writeFileSync('plans.json',JSON.stringify(plans,null,2)+'\n')

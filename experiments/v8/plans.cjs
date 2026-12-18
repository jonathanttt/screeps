'use strict'
// Commit the random draws before trying policies. Rank each seed separately.
const fs=require('node:fs'),assert=require('node:assert/strict')
const crypto=require('node:crypto'),modulesFor=require('./modules.cjs')
process.chdir(__dirname)
const seeds=require('./seeds.json'),plans=[]
function add(id,p,parent,baseline=false){plans.push({id,plan:p,parent,baseline})}
function select(prefix,seed){
  const rows=plans.filter(r=>r.plan.seed===seed&&r.id.startsWith(prefix)).map(r=>{
    const d=JSON.parse(fs.readFileSync('results/'+r.id+'.json','utf8'))
    assert.equal(d.hash,crypto.createHash('sha256').update(JSON.stringify(modulesFor(r))).digest('hex'))
    assert.equal(d.firstError,null)
    return {r,t:d.milestones.rcl3||Infinity,s:d.checkpoints[2000].upgrades}
  })
  return rows.sort((a,b)=>a.t-b.t||b.s-a.s||a.r.id.localeCompare(b.r.id))[0].r
}
for(const [k,seed] of seeds.entries()){
  const n=k+1
  for(const [j,site] of ['center','local','trade','upgrade','rush'].entries())
    add('s'+n+(j+1),{seed,site,strategy:'flow',pair:true,remoteSources:1,fleet:1,upgraders:13,flex:true,path:'load'},null,!j)
  const presets=[
    {site:'local',pair:true,remoteSources:2,fleet:1},
    {site:'rush',pair:false,remoteSources:1,fleet:1},
    {site:'trade',pair:false,remoteSources:2,fleet:1.15}
  ]
  presets.forEach((p,j)=>add('a'+n+(j+1),{seed,strategy:'adaptive',pioneer:true,upgraders:14,...p}))
}
if(['refine','final'].includes(process.argv[2]))for(const [k,seed] of seeds.entries()){
  const leader=select('s',seed)
  const variants=[
    {pair:false,remoteSources:2,upgraders:15,fleet:1.12},
    {pair:true,remoteSources:0,upgraders:10,fleet:1,flex:false},
    {pair:false,remoteSources:1,upgraders:13,fleet:0.88,path:'dry'},
    {pair:true,remoteSources:2,upgraders:15,fleet:0.9,path:'short'}
  ]
  variants.forEach((p,j)=>add('f'+(k+1)+(j+1),{...leader.plan,...p},leader.id))
  console.log(seed,'selected placement',leader.id,leader.plan.site)
}
if(process.argv[2]==='final')for(const [k,seed] of seeds.entries()){
  const leader=select('a',seed)
  const sites=select('s',seed)
  const variants=[
    {design:'quick',site:sites.plan.site,pair:true,remoteSources:2,upgraders:15,fleet:1,retireAt:2750},
    {design:'lean',remoteSources:2,pair:false,fleet:1.05,retireAt:2800},
    {design:'buffer',pair:false,fleet:0.92,remoteSources:2,upgraders:14,retireAt:2600}
  ]
  variants.forEach((p,j)=>add('o'+(k+1)+(j+1),{...leader.plan,...p},leader.id))
  console.log(seed,'adapted',leader.id)
}
fs.writeFileSync('plans.json',JSON.stringify(plans,null,2)+'\n')

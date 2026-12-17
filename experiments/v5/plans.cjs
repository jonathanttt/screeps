'use strict'
const fs=require('node:fs')
process.chdir(__dirname)
const s2=require('./../v4/sprint.json').find(r=>r.id==='s2').plan
const plans=[{id:'s2',strategy:'s2',plan:s2}]
function add(strategy,id,params,label){
  const [leadM,leadC,leadU,adjust]=params
  const plan={...s2,leadM,leadC,leadU,...adjust}
  plans.push({id,strategy,plan,label})
}
const rotation=[[50,0,0],[0,45,0],[0,0,35],[50,45,30],[75,65,35],[42,35,0],[115,100,50],[65,70,100]]
rotation.forEach((p,i)=>add('rotation','r'+(i+1),p,'輪班'))
const supply=[
  [0,0,0,1100,30,0],[0,0,0,1000,28,2],[0,0,0,1250,34,2],[0,0,0,1300,30,1],
  [50,45,30,1100,30,0],[65,60,40,1250,34,2],[50,45,0,1300,26,2],[80,75,60,1200,30,1]
]
supply.forEach(([m,c,u,reserveAt,cushion,spawnQuota],i)=>{
  add(i<4?'supply':'combo','b'+(i+1),[m,c,u,{reserveAt,releaseAt:1510,cushion,spawnQuota}],'預存補給')
})
const flow=[
  [0,0,1450,31,4,9],[0,0,2600,30,5,7],[0,0,1450,30,5,6],[0,0,0,30,5,6],
  [1,0,0,31,4,9],[1,1,0,31,4,7],[1,0,1450,30,5,7],[1,1,1450,30,4,6]
]
flow.forEach(([d,t,extraU,y,waitFar,waitNear],i)=>add('flow','x'+(i+1),[65,70,100,{
  dropStart:!!d,tiny:!!t,extraU,upgraders:extraU?11:10,docks:[[23,y],[27,31]],waitFar,waitNear
}],extraU?'增援升級':'加速交貨'))
// Change one or more leads while keeping the X2 route, body plan and waiting rules.
const matched=[[0,0,0],[50,45,0],[50,45,30],[65,70,0],[0,70,100],[65,0,100],[40,40,0],[35,50,45]]
const parent=plans.find(r=>r.id==='x2').plan
matched.forEach(([leadM,leadC,leadU],i)=>plans.push({id:'m'+(i+1),strategy:'flow',label:'增援升級',plan:{...parent,leadM,leadC,leadU}}))
// In adaptive mode use actual RCL3 first, then vacancies and starvation at T2500.
const shortlist=plans.filter(r=>r.plan.extraU===2600)
const parents=process.argv.includes('--adapt') ? shortlist.map(r=>{
  const d=JSON.parse(fs.readFileSync('results/'+r.id+'.json','utf8'))
  if(d.firstError||!d.milestones.rcl3||JSON.stringify(d.plan)!==JSON.stringify(r.plan))throw Error('Check '+r.id)
  const {vacant,hungry}=d.checkpoints[2500]
  return {id:r.id,hit:d.milestones.rcl3,vacant,hungry}
}).sort((a,b)=>a.hit-b.hit||a.vacant-b.vacant||a.hungry-b.hungry||a.id.localeCompare(b.id)).slice(0,2).map(r=>r.id):['m2','m4']
console.log('Tuning',parents)
const refinements=[
  {smallFirst:true},{smallFirst:true,smallSecond:true},{smallSecond:true},
  {reserveAt:1300,releaseAt:1510,cushion:30,spawnQuota:2}
]
for(const id of parents)for(const [index,opts] of refinements.entries()){
  const p=shortlist.find(r=>r.id===id).plan
  const n=4*parents.indexOf(id)+index+1
  plans.push({id:'t'+n,strategy:'tune',parent:id,label:opts.reserveAt?'增援預存':'精簡增援',plan:{...p,...opts}})
}
fs.writeFileSync('plans.json',JSON.stringify(plans,null,2)+'\n')

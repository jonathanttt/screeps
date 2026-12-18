'use strict'
const fs=require('node:fs')
process.chdir(__dirname)
const f1=require('../v6/plans.json').find(r=>r.id==='f1').plan
const plans=[{id:'f1',plan:f1}]
function add(id,settings,parent){
  const base=parent?plans.find(r=>r.id===parent).plan:{...f1,remoteAt:480,remoteEnd:2150,remoteSources:1,remoteMiners:2,
    remoteHaulers:2,remoteUpgraders:2,remoteSpawn:true,roads:false,reserve:false}
  plans.push({id,parent,plan:{...base,...settings}})
}
const initial=[
 {},{remoteAt:350,headStart:2},{remoteAt:550,remoteUpgraders:3},{remoteAt:400,headStart:2,remoteSources:2,remoteUpgraders:4},
 {remoteAt:550,remoteSources:2,remoteUpgraders:4},{remoteAt:350,headStart:2,remoteSpawn:false,remoteUpgraders:3},
 {remoteAt:480,roads:true,roadLength:3},{remoteAt:400,headStart:2,remoteSources:2,remoteUpgraders:4,roads:true,roadLength:3}
]
initial.forEach((p,i)=>add('a'+(i+1),p))
// Compare late and early extension construction against otherwise identical unreserved runs.
add('p1',{reserve:true},'a2')
add('p2',{reserve:true},'a4')
add('p3',{reserve:true,reserveEarly:true,retireAt:6000,extraU:6000},'a2')
add('p4',{reserve:true,reserveEarly:true,retireAt:6000,extraU:6000},'a4')
// Expand the two-source case. Vary first dispatch, replacement horizon and delivery targets.
const expansion=[
 {remoteUpgraders:5},{remoteUpgraders:5,remoteSpawn:false},
 {remoteUpgraders:5,remoteAt:350,headStart:4,remoteEnd:2450},
 {remoteUpgraders:5,remoteAt:320,headStart:2,remoteEnd:2350,remoteSpawn:false},
 {remoteUpgraders:5,remoteAt:460,headStart:5,remoteEnd:2300,remoteBuffer:350},
 {remoteUpgraders:5,remoteAt:370,headStart:3,remoteEnd:2250,remoteBuffer:300,roads:true,roadLength:1},
 {remoteUpgraders:5,remoteAt:370,headStart:3,remoteEnd:2250,remoteBuffer:300},
 {remoteUpgraders:5,remoteAt:370,headStart:3,remoteEnd:2250,remoteBuffer:300,roads:true,roadLength:6}
]
expansion.forEach((p,i)=>add('b'+(i+1),p,'a4'))
add('p5',{reserve:true},'b1')
add('p6',{reserve:true,reserveEarly:true,reserveEarlyAt:800,retireAt:6000,extraU:6000},'b1')
add('p7',{reserve:true},'b6')
add('p8',{reserve:true,reserveEarly:true,reserveEarlyAt:900,retireAt:6000,extraU:6000},'b6')
// Use the fastest no-road starter as the parent, then vary lanes and unload duration.
function select(ids){
  const ranked=plans.filter(row=>ids.includes(row.id)).map(row=>{
    const d=JSON.parse(fs.readFileSync('results/'+row.id+'.json','utf8'))
    const hash=require('node:crypto').createHash('sha256').update(JSON.stringify(require('./modules.cjs')(row))).digest('hex')
    if(d.firstError || !d.milestones.rcl3 || d.hash!==hash)throw Error('Rerun '+row.id)
    return {id:row.id,t:d.milestones.rcl3,s:d.checkpoints[2000].upgrades}
  })
  return ranked.sort((a,b)=>a.t-b.t||b.s-a.s||a.id.localeCompare(b.id))[0].id
}
const stage=process.argv[2]||'base'
if(['mix','full','terrain'].includes(stage)){
  const best=select(plans.filter(p=>!p.id.startsWith('p')&&p.plan.remoteSources===2&&!p.plan.roads).map(r=>r.id))
  const variations=[
    {interleave:true},{handoff:4},{interleave:true,handoff:4},{interleave:true,handoff:3,remoteEnd:2250,remoteAt:330,headStart:4},
    {interleave:true,handoff:4,remoteEnd:2100,remoteAt:350,headStart:4}, {interleave:true,handoff:4,remoteAt:300,headStart:4,remoteSpawn:false},
    {interleave:true,handoff:5,remoteAt:360,headStart:6,remoteEnd:2300,remoteBuffer:350},
    {interleave:true,handoff:3,remoteAt:360,headStart:4,remoteHaulers:3,remoteEnd:2170}
  ]
  variations.forEach((p,i)=>add('c'+(i+1),p,best))
  console.log('Selected for direct-delivery tests',best)
}
if(['full','terrain'].includes(stage)){
  ;[['WCMM',7,2],['WCCMM',6,2],['WCCCM',6,2],['WCCMM',6,0,true]].forEach(([hybridBody,hybridCount,remoteUpgraders,hybridSelf=false],i)=>
    add('h'+(i+1),{hybridBody,hybridCount,hybridSelf,remoteAt:430,remoteMiners:0,remoteHaulers:0,remoteUpgraders}))
  ;[{apprentice:1},{apprentice:2},{apprentice:1,lightRanks:1},{apprentice:2,lightRanks:2,courier:true}].forEach((p,i)=>add('x'+(i+1),p,'c2'))
}
if(stage==='terrain'){
  const best=(group)=>select(plans.filter(r=>r.id.startsWith(group)).map(r=>r.id))
  const direct=best('c'),flex=best('x'),hybrid=best('h')
  ;['f1',direct,flex,hybrid,'p5'].forEach((parent,i)=>add('t'+(i+1),{terrain:'ridge'},parent))
  ;['short','dry','load'].forEach((pathMode,i)=>add('t'+(i+6),{pathMode},'t2'))
  ;[1,3].forEach((roadLength,i)=>add('t'+(i+9),{roads:true,roadLength},'t8'))
  ;['dry','load'].forEach((pathMode,i)=>add('t'+(i+11),{pathMode},'t3'))
}
fs.writeFileSync('plans.json',JSON.stringify(plans,null,2)+'\n')

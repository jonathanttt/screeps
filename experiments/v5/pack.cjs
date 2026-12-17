'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs')
process.chdir(__dirname)
const fields='harvested upgrades loss build spent rcl progress nearHarvest farHarvest bank hungry vacant born'.split(' ')
const table=[]
const plans=require('./plans.json')
// Different finish and RCL2 times rarely share a map frame. Save the measured
// counters at those ticks to align both columns without interpolating a position.
const keyTicks=new Set(plans.flatMap(({id})=>{
  const {rcl2,rcl3}=JSON.parse(fs.readFileSync('results/'+id+'.json','utf8')).milestones
  return [rcl2,rcl3]
}))
function load(entry){
  const {id,plan:p,label:policy='原版直送'}=entry
  const get=ext=>fs.readFileSync('results/'+id+ext,'utf8')
  const d=JSON.parse(get('.json'))
  const {milestones,stats}=d
  assert.equal(d.id,id)
  assert.equal(d.engine,'4.3.4')
  assert.equal(d.processor,'4.4.3')
  assert.deepEqual(d.plan,p)
  assert.equal(d.hash,crypto.createHash('sha256').update(JSON.stringify(modules(entry))).digest('hex'))
  assert.equal(d.firstError,null)
  assert.equal(d.room,'W2N2')
  assert.deepEqual(d.sources,[[17,21],[35,18]])
  assert.deepEqual(d.controller,[25,34])
  const [header,...lines]=get('.csv').trim().split(/\r?\n/)
  const keys=header.split(',')
  let vacancies=0,prev=0
  const samples=lines.map((l,i)=>{
    const s=Object.fromEntries(l.split(',').map((v,j)=>[keys[j],Number(v)]))
    assert.equal(s.tick,i+1)
    assert.equal(s.errors,0)
    assert.equal(s.upgrades,(s.rcl===3?45200:s.rcl===2?200:0)+s.progress)
    assert.equal(s.harvested,s.nearHarvest+s.farHarvest)
    assert.equal(s.harvested+300+s.passive,s.loss+s.spent+s.upgrades+s.bank+s.carried+s.buried+s.pile+s.build+s.stored+s.repair)
    assert.equal(s.containers,0)
    if(s.tick>=600)vacancies+=Math.max(0,3-s.nearPresent)+Math.max(0,3-s.farPresent)
    assert.equal(s.vacant,vacancies)
    assert(s.hungry>=prev&&s.hungry-prev<=s.upgraders)
    prev=s.hungry
    return s
  })
  assert.equal(samples.find(s=>s.rcl===3).tick,milestones.rcl3)
  assert.equal(samples.find(s=>s.rcl===2).tick,milestones.rcl2)
  assert.deepEqual(samples.at(-1),stats)
  for(const [t,s] of Object.entries(d.checkpoints))assert.deepEqual(samples[t-1],s)
  const frames=d.frames.map(f=>{
    const s=samples[f.tick-1]
    assert.equal(s.alive,f.dots.length)
    const empty=f.dots.filter(([name,x,y,e])=>name[0]==='u'&&!e&&Math.max(Math.abs(x-25),Math.abs(y-34))<=3).length
    assert.equal(s.hungry-(samples[f.tick-2]?.hungry||0),empty)
    return {...f,...Object.fromEntries(fields.map(k=>[k,s[k]]))}
  })
  assert.equal(frames.at(-1).tick,stats.tick)
  const baseline=id==='s2'
  if(baseline)assert.equal(milestones.rcl3,3063)
  const plan={leadM:0,leadC:0,leadU:0,...p,policy}
  const label=baseline?'V4 S2':id.toUpperCase()+' · '+policy
  const extra=p.extraU===1450?'首代增派 1 名升級工，退役後不補。':p.extraU?'近側加派第 11 名升級工。':'10 名升級工。'
  const detail=(p.dropStart?'首名礦工改為落地採礦。':'')+(p.tiny?'首車只帶 1 CARRY。':'')+
    (p.smallFirst||p.smallSecond?((p.smallFirst&&p.smallSecond?'兩代':p.smallFirst?'首代':'第二代')+'增援工只有 1 WORK。'):'')+
    (p.reserveAt?'T'+p.reserveAt+' 起暫停提取基地能源'+(p.spawnQuota?'，最多 '+p.spawnQuota+' 車回補':'')+'。':'')
  const description=extra+'交貨點 '+p.docks.map(d=>'('+d.join(',')+')').join('、')+'。'+detail
  const s=samples[2499]
  table.push([id,entry.strategy,entry.parent,plan.leadM,plan.leadC,plan.leadU,p.upgraders,p.extraU,p.reserveAt,p.spawnQuota,
    p.cushion,...p.docks.flat(),p.waitNear||9,p.waitFar,+!!p.smallFirst,+!!p.smallSecond,milestones.rcl2,stats.tick,
    s.hungry,s.vacant,s.upgrades,stats.hungry,stats.vacant,stats.born,stats.spent,stats.harvested,stats.loss,stats.errors,d.hash])
  const sameTick={}
  for(const t of keyTicks){
    if(t>stats.tick||frames.some(f=>f.tick===t))continue
    const s=samples[t-1]
    sameTick[t]=Object.fromEntries(['tick','upgrades','vacant','hungry','born','harvested','spent','loss'].map(k=>[k,s[k]]))
  }
  return {id,label,description,plan,baseline,milestones,frames,stats,sameTick}
}
const runs=plans.map(load).sort((a,b)=>a.stats.tick-b.stats.tick||a.id.localeCompare(b.id))
assert.equal(new Set(runs.map(r=>r.id)).size,41)
const csv='id,strategy,parent,leadM,leadC,leadU,upgraders,extraUntil,reserveAt,spawnQuota,cushion,nearX,nearY,farX,farY,waitNear,waitFar,smallFirst,smallSecond,rcl2,rcl3,hungry2500,vacant2500,upgrades2500,hungry,vacant,born,spent,harvested,loss,errors,sha256\n'
table.sort((a,b)=>a[20]-b[20])
fs.writeFileSync('../../docs/v5-results.csv',csv+table.map(row=>row.join(',')).join('\n')+'\n')
fs.writeFileSync('../../docs/v5-data.js','window.V5DATA='+JSON.stringify({runs})+'\n')
console.log(runs.length,'verified,',runs.filter(r=>r.stats.tick<3000).length,'under 3000. Best:',runs[0].id,runs[0].stats.tick)

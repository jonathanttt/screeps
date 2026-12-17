'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs')
process.chdir(__dirname)
const report='upgrades harvested spent loss bank passive carried pile buried reroutes assistTrips assistEnergy assistTaken assistBank hungry vacant'.split(' ')
const ceiling=2*3000*(1+Math.floor(2000/300))+300+2000
const fields='harvested upgrades loss build spent rcl progress nearHarvest farHarvest bank hungry vacant born passive carried pile buried assistTrips assistTaken assistBank assistEnergy reroutes'.split(' ')
const table=[]
const plans=require('./plans.json')
// Different finish and RCL2 times rarely share a map frame. Save the measured
// counters at those ticks to align both columns without interpolating a position.
const keyTicks=new Set(plans.flatMap(({id})=>{
  const {rcl2,rcl3}=JSON.parse(fs.readFileSync('results/'+id+'.json','utf8')).milestones
  return [rcl2,rcl3]
}))
function load(entry){
  const {id,plan:p}=entry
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
    assert(s.assistBank<=s.assistEnergy && s.assistEnergy<=s.assistTaken)
    if(!p.assistJob)assert.equal(s.assistTaken,0)
    if(!p.routeGap)assert.equal(s.reroutes,0)
    if(s.tick<=2000){
      assert(s.passive<=s.tick)
      assert(s.upgrades+s.spent<=ceiling)
      assert(s.nearHarvest<=21000 && s.farHarvest<=21000)
    }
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
  const baseline=id==='m2'
  if(baseline)assert.equal(milestones.rcl3,2991)
  const dispatch=p.routeGap?'跨側改派 '+p.routeGap+' tick':'固定分線'
  const opening=p.early?['提前回運','先開遠礦','先補遠車','近礦雙車'][p.rush||0]:'原版開局'
  const assist=p.assistJob?(p.assistSpawn?'協助補基地':'協助送控制器'):'專心升級'
  const plan={...p,dispatch,opening,assist}
  const group={i:'開局投資',d:'動態派車',a:'支援搬運',c:'組合測試',f:'調整對照'}
  const label=baseline?'V5 M2':id.toUpperCase()+' · '+group[id[0]]
  const text=[
    p.early?'首車 '+(p.tiny?100:200)+' 能源，首名礦工每趟最多帶 '+(p.loadFirst||48)+'。':'',
    p.routeGap?'T'+p.routeFrom+' 起比較兩側庫存，最多繞 '+p.maxExtra+' 格。':'',
    p.assistJob?(p.assistJob==='u10'?'增援工':'首名升級工')+'在 T'+p.assistAt+'～'+p.assistEnd+' 連續空手 '+p.assistDry+' tick 可支援。':'',
    baseline?'與 V5 相同的孵化順序、提前交班和雙側交貨點。':''
  ]
  const description=text.join('')
  const summary={id,strategy:entry.strategy,parents:(entry.parents||[]).join(' '),rcl2:milestones.rcl2,rcl3:stats.tick,
    routeGap:p.routeGap,routeFrom:p.routeFrom,maxExtra:p.maxExtra,spawnQuota:p.spawnQuota,early:+!!p.early,rush:p.rush||0,
    firstCarrier:p.tiny?100:200,loadFirst:p.loadFirst||48,assistJob:p.assistJob,assistDry:p.assistDry,assistLoad:p.assistLoad,
    assistAt:p.assistAt,assistEnd:p.assistEnd,assistSpawn:+!!p.assistSpawn,assistPriority:+!!p.assistPriority}
  for(const t of [500,1999,2000])for(const k of report)summary[k+t]=samples[t-1][k]
  for(const k of report)summary[k]=stats[k]
  table.push({...summary,errors:stats.errors,sha256:d.hash})
  const sameTick={}
  for(const t of keyTicks){
    if(t>stats.tick||frames.some(f=>f.tick===t))continue
    const s=samples[t-1]
    sameTick[t]=Object.fromEntries(['tick',...fields].map(k=>[k,s[k]]))
  }
  return {id,label,description,plan,baseline,milestones,frames,stats,sameTick}
}
const runs=plans.map(load).sort((a,b)=>a.stats.tick-b.stats.tick||a.id.localeCompare(b.id))
assert.equal(new Set(runs.map(r=>r.id)).size,41)
table.sort((a,b)=>a.rcl3-b.rcl3||a.id.localeCompare(b.id))
const keys=Object.keys(table[0])
fs.writeFileSync('../../docs/v6-results.csv',keys.join(',')+'\n'+table.map(r=>keys.map(k=>r[k]).join(',')).join('\n')+'\n')
fs.writeFileSync('../../docs/v6-data.js','window.V6DATA='+JSON.stringify({ceiling,runs})+'\n')
console.log(runs.length,'verified,',runs.filter(r=>!r.baseline&&r.stats.tick<3000).length,'V6 under 3000. Best:',runs[0].id,runs[0].stats.tick)

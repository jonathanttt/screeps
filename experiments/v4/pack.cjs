'use strict'
const fs=require('node:fs'), crypto=require('node:crypto'), assert=require('node:assert/strict')
process.chdir(__dirname)
const groups={plans:'main',finals:'finalist',sprint:'sprint',express:'express',dash:'dash'}
const types={plans:'初選',finals:'直交',sprint:'輕量開局',express:'基地補給',dash:'交貨微調'}
const fields='harvested upgrades loss build spent rcl progress nearHarvest farHarvest bank'.split(' ')
const runs=[],table=[]
for(const [group,strategy] of Object.entries(groups)){
  const main=fs.readFileSync(strategy+'.js','utf8')
  for(const {id,plan,hit,rank,trial,parent} of require('./'+group+'.json')){
    const get=ext=>fs.readFileSync('results/'+id+ext,'utf8')
    const d=JSON.parse(get('.json'))
    const {milestones,stats}=d
    const modules={main,plan:'module.exports='+JSON.stringify(plan)}
    assert.equal(d.id,id)
    assert.deepEqual(d.plan,plan)
    assert.equal(d.hash,crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex'))
    assert.equal(d.firstError,null)
    assert.equal(d.engine,'4.3.4')
    assert.equal(d.processor,'4.4.3')
    const [header,...lines]=get('.csv').trim().split(/\r?\n/)
    const keys=header.split(',')
    const samples=lines.map((l,i)=>{
      const row=Object.fromEntries(l.split(',').map((v,j)=>[keys[j],+v]))
      assert.equal(row.tick,i+1)
      assert.equal(row.errors,0)
      assert.equal(row.upgrades,(row.rcl===3?45200:row.rcl===2?200:0)+row.progress)
      assert.equal(row.harvested,row.nearHarvest+row.farHarvest)
      assert.equal(row.harvested+300+row.passive,row.loss+row.spent+row.upgrades+row.bank+row.carried+row.buried+row.pile+row.build+row.stored+row.repair)
      if(row.tick<plan.buildAt)assert.equal(row.build,0)
      return row
    })
    assert.equal(samples.find(s=>s.rcl===3).tick,milestones.rcl3)
    assert.equal(samples.find(s=>s.rcl===2).tick,milestones.rcl2)
    assert.deepEqual(samples.at(-1),stats)
    assert.equal(stats.tick,milestones.rcl3)
    assert.equal(stats.build,5000*plan.containers)
    const frames=d.frames.map(f=>{
      const s=samples[f.tick-1]
      assert.equal(s.alive,f.dots.length)
      return {...f,...Object.fromEntries(fields.map(k=>[k,s[k]]))}
    })
    assert.equal(frames.at(-1).tick,stats.tick)
    const start=samples.find(s=>s.build>0)?.tick
    const order=plan.order.filter(k=>k[0]!=='u'||Number(k.slice(1))<plan.upgraders)
    if(plan.shuttleBank)order.splice(13,0,'c4')
    const label=({control:'開局對照',bin1:'單容器',bin2:'雙容器'})[id]||
      (group==='plans'?'初選 #'+rank:id.toUpperCase()+' · '+types[group])
    const info=group==='plans'?'預估 '+hit.toLocaleString('en-US')+' tick。':
      (plan.lightMiner?'首名礦工 1 WORK。':'')+(plan.tiny?'小型搬運。':plan.lightTruck?'首車 2 CARRY、2 MOVE。':'')+
      (plan.shuttleBank?'加派基地補給車。':'')+(plan.refuel===false?'停用基地取能。':'')
    const description=info+'交貨點 '+plan.docks.map(d=>'('+d.join(',')+')').join('、')+'。'+
      (plan.containers?plan.containers+' 座容器，最早 T'+plan.buildAt+' 開工，首筆施工 T'+start+'。':'無容器。')+
      '6 礦工、'+(plan.shuttleBank?5:4)+' 搬運、'+plan.upgraders+' 升級，T'+plan.retireAt+' 停止補人。'
    runs.push({id,label,description,initial:group==='plans',plan,milestones,frames})
    table.push([id,group,parent,trial,rank,hit,milestones.rcl2,stats.tick,samples[2998]?.upgrades,samples[2999]?.upgrades,
      plan.containers,plan.buildAt,start,milestones.container,stats.build,...plan.docks.flat(),plan.upgraders,plan.retireAt,
      order.join(' '),stats.spent,stats.harvested,stats.loss,stats.errors,d.hash])
  }
}
assert.equal(new Set(runs.map(r=>r.id)).size,40)
const total=runs.length
const v3=JSON.parse(fs.readFileSync('../../docs/v3-data.js','utf8').slice('window.V3DATA='.length))
runs.push(v3.runs.find(r=>r.id==='v3direct'))
runs.sort((a,b)=>a.milestones.rcl3-b.milestones.rcl3)
table.sort((a,b)=>a[7]-b[7])
const csv='id,group,parent,trial,searchRank,estimatedRCL3,rcl2,rcl3,upgrades2999,upgrades3000,containers,buildAt,firstBuild,firstContainer,build,nearX,nearY,farX,farY,upgraders,retireAt,order,spent,harvested,loss,errors,sha256\n'
fs.writeFileSync('../../docs/v4-results.csv',csv+table.map(row=>row.join(',')).join('\n')+'\n')
fs.writeFileSync('../../docs/v4-data.js','window.V4DATA='+JSON.stringify({total,runs})+'\n')
console.log(total,'verified runs. Fastest:',runs[0].id,runs[0].milestones.rcl3)

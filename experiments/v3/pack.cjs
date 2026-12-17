'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const source=path.resolve(__dirname,process.argv[2]||'results')
const output=path.resolve(__dirname,process.argv[3]||'../../docs')
const descriptions={
  v3direct:['V3 直送','近 3、遠 3。6 礦工直接交給 4 名搬運工，兩路貨物在控制器旁定點卸下，10 名升級工就地取貨。不建容器。'],
  v3directbin:['V3 雙容器','沿用直送版的身體、6／4／10 人數與站位，兩個卸貨點各建一座容器，由升級工施工，合計花費 10,000 能源。'],
  v3hybrid:['V3 單容器直送','近 3、遠 3。6 礦工直接交給 6 名搬運工，8 名升級工在控制器旁建一座容器後定點取貨。'],
  v3relay:['V3 定點接力','沿用 V2 的身體和 8／4／16 名額，近 4、遠 4。4 名升級工到礦旁採集及交貨，礦工按再生時間調節產量。'],
  v3container:['V3 原配方建倉','沿用 V2 的身體和 8／4／16 名額，近 4、遠 4。優先孵化礦工、搬運工，升級工建造控制器旁的容器。'],
  v2:['V2 對照','近 4、遠 4。8 礦工、4 搬運工、16 升級工。6 名升級工駐守控制器，其餘往返礦區取貨。']
}
const fields='harvested upgrades loss build spent rcl progress nearHarvest farHarvest bank'.split(' ')
const runs=Object.entries(descriptions).map(([id,[label,description]])=>{
  const get=ext=>fs.readFileSync(path.join(source,id+ext),'utf8')
  const d=JSON.parse(get('.json'))
  assert.equal(d.hash,crypto.createHash('sha256').update(JSON.stringify({main:fs.readFileSync(path.join(__dirname,id+'.js'),'utf8')})).digest('hex'))
  assert.equal(d.firstError,null)
  const [header,...lines]=get('.csv').trim().split(/\r?\n/)
  const keys=header.split(',')
  const samples=lines.map((l,i)=>{
    const row=Object.fromEntries(l.split(',').map((v,j)=>[keys[j],+v]))
    assert.equal(row.tick,i+1)
    assert.equal(row.errors,0)
    assert.equal(row.upgrades,(row.rcl===3?45200:row.rcl===2?200:0)+row.progress)
    assert.equal(row.harvested,row.nearHarvest+row.farHarvest)
    assert.equal(row.harvested+300+row.passive,row.loss+row.spent+row.upgrades+row.bank+row.carried+row.buried+row.pile+(row.build||0)+(row.stored||0)+(row.repair||0))
    return row
  })
  const {milestones,stats}=d
  assert.equal(samples.find(s=>s.rcl===3).tick,milestones.rcl3)
  assert.equal(samples.find(s=>s.rcl===2).tick,milestones.rcl2)
  assert.equal(stats.tick,milestones.rcl3)
  assert.equal(stats.build||0,5000*(stats.containers||0))
  const frames=d.frames.map(f=>{
    const s=samples[f.tick-1]
    assert.equal(s.alive,f.dots.length)
    return {containers:[],...f,...Object.fromEntries(fields.map(k=>[k,s[k]||0]))}
  })
  assert.equal(frames.at(-1).tick,stats.tick)
  console.log(id,stats.tick,stats.build||0,stats.loss,frames.length)
  return {id,label,description,milestones,frames}
}).sort((a,b)=>a.milestones.rcl3-b.milestones.rcl3)
fs.writeFileSync(path.join(output,'v3-data.js'),'window.V3DATA='+JSON.stringify({runs})+'\n')

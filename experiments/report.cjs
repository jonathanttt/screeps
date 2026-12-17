const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict')
function report(dir){
  const data={}
  const lines=['scenario,version,tick,harvested,upgrades,supplied,rcl,progress,extensions,alive,spawnOrders,retirements,errors,firstHarvest,rcl2,extension,lastHarvest,lastUpgrade,firstErrorTick']
  for(const scenario of ['plain','ridge','cold']){
    const pair=data[scenario]=(scenario==='cold'?['original','v1']:['original','v1','logfix']).map(v=>{
      const id=scenario+'-'+v
      const load=ext=>fs.readFileSync(path.join(dir,id+ext),'utf8')
      const run=JSON.parse(load('.json'))
      const rows=load('.csv').trim().split(/\r?\n/).slice(1)
      assert.equal(rows.length,run.stats.tick)
      assert.equal(run.frames.at(-1).tick,run.stats.tick)
      run.errorTick=rows.findIndex(row=>Number(row.split(',').at(-1))>0)+1
      const {firstHarvest,rcl2,extension}=run.milestones
      lines.push([scenario,v,...Object.values(run.stats),firstHarvest,rcl2,extension,run.lastHarvest,run.lastUpgrade,run.errorTick||''].join(','))
      return run
    })
    for(const other of pair.slice(1)){
    for(const f of ['terrain','memory','room','engine','controller','baseline'])assert.deepEqual(pair[0][f],other[f])
    assert.equal(pair[0].stats.tick,other.stats.tick)
    assert.deepEqual(pair[0].frames[0].sources,other.frames[0].sources)
    assert.deepEqual(pair[0].frames[0].structures,other.frames[0].structures)
  }
  }
  for(const v of [0,1])assert.equal(new Set(Object.values(data).map(pair=>pair[v].hash)).size,1)
  fs.writeFileSync(path.join(dir,'summary.csv'),lines.join('\n')+'\n')
  const html=fs.readFileSync('template.html','utf8').replace('/*RESULTS*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  fs.writeFileSync(path.join(dir,'report.html'),html)
  fs.writeFileSync('report.html',html)
  console.log(lines.join('\n'), '\nSaved',path.resolve(dir,'report.html'))
}
module.exports=report
if(require.main===module)report(process.argv[2])

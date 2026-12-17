const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function report(dir){
  const data=[]
  const csv=['profile,ticks,harvest,near,far,harvestPerTick,deltaPct,spawnAndExtensions,controllerPoints,rcl2Tick,buildPoints,extensions,fiveMiners,allInPosition,errors']
  for(const name of ['v1','near2','near3']){
    const file=path.join(dir,'plain-'+name)
    const r=JSON.parse(fs.readFileSync(file+'.json','utf8')), m=r.mining,s=r.stats
    const lines=fs.readFileSync(file+'-sources.csv','utf8').trim().split(/\r?\n/)
    const keys=lines.shift().split(',')
    const idx=k=>keys.indexOf(k)
    assert.equal(lines.length,s.tick)
    assert.equal(s.errors,0,r.firstError||name)
    assert.equal(m.baseHash,data[0]?.hash||r.hash)
    assert.deepEqual(m.mined.reduce((a,b)=>a+b),s.harvested)
    assert.equal(Object.values(m.combos).reduce((a,b)=>a+b,0),m.full)
    if(m.full)assert.equal(m.combos[(m.quota||[5,0]).join('/')],m.full)
    if(data.length)for(const key of ['engine','room','terrain','controller','memory'])assert.deepEqual(data[0][key],r[key])
    if(data.length)assert.equal(data[0].stats.tick,s.tick)
    for(const f of r.frames){
      const row=lines[f.tick-1].split(',').map(Number)
      for(const k of keys)f[k]=row[idx(k)]
      assert.equal(f.nearHarvest+f.farHarvest,f.harvested)
      for(const [i,key] of ['nearPresent','farPresent'].entries()){
        const [x,y]=f.sources[i]
        const count=f.dots.filter(d=>d[2]==='energyMiner'&&!d[4]&&Math.max(Math.abs(d[0]-x),Math.abs(d[1]-y))<=1).length
        assert.equal(count,f[key])
      }
    }
    data.push(r)
    const pct=(s.harvested/data[0].stats.harvested-1)*100
    csv.push([name,s.tick,s.harvested,...m.mined,(s.harvested/s.tick).toFixed(3),pct.toFixed(2),s.supplied,s.upgrades,r.milestones.rcl2,m.build,s.extensions,m.full,m.inPosition,s.errors].join(','))
  }
  fs.writeFileSync(path.join(dir,'summary.csv'),csv.join('\n')+'\n')
  console.log(csv.join('\n'))
  const html=fs.readFileSync('mining-template.html','utf8').replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  fs.writeFileSync(path.join(dir,'mining.html'),html)
  fs.writeFileSync('mining.html',html)
}
module.exports=report
if(require.main===module)report(process.argv[2])

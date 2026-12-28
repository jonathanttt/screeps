'use strict'
// Offline only. Use cumulative counters for flows, 50-tick samples for presence.
const assert=require('node:assert/strict')
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path')
const {income}=require('../engine/score.cjs')
function slices(d,i){
  const {frames,players,rooms}=d
  const p=players[i],range=d.performance[i].periods
  assert.equal(frames.length,401)
  assert.equal(frames[0].tick,1)
  assert(Number.isInteger(p.room))
  const out=[]
  for(let w=0;w<4;w++){
    const start=w*100,now=frames[start+100],old=w?frames[start]:null
    const delta=get=>get(now)-(old?get(old):0)
    const r={home:delta(f=>f.scores[i].harvest-f.scores[i].remoteHarvest),
      remote:delta(f=>f.scores[i].remoteHarvest),del:delta(f=>f.flow[i].delivered),net:delta(f=>income(f,i)),
      upgrades:delta(f=>f.scores[i].upgrades),military:delta(f=>f.account.sides[i].escortCost+f.account.sides[i].raidCost),
      cpu:range[w].cpu.mean,over:range[w].over20/50}
    let miners=0,occupied=0,coexist=0,producing=0,harvest=0
    for(let k=start+1;k<=start+100;k++){
      const f=frames[k]
      assert.equal(f.tick,k*50)
      const away=f.creeps.filter(c=>c[0]===i&&c[1]!==p.room&&c[4]==='rm')
      const sites=new Set(away.map(c=>c[1]))
      const rivals=new Set(f.creeps.filter(c=>c[0]!==i&&c[4]==='intercept').map(c=>c[1]))
      miners+=away.length
      occupied+=sites.size
      for(const id of sites)if(rivals.has(id))coexist++
      // First sample includes tick 1. Do not subtract the initial snapshot.
      const prev=k===1?{}:frames[k-1].scores[i].rooms
      for(const [key,n]of Object.entries(f.scores[i].rooms)){
        assert(rooms.includes(key)&&key!==rooms[p.room])
        const diff=n-(prev[key]||0)
        assert(diff>=0)
        if(diff>0)producing++
        harvest+=diff
      }
    }
    assert.equal(harvest,r.remote)
    assert(Object.values(r).every(Number.isFinite))
    out.push({...r,miners:miners/100,occupied:occupied/100,coexist:coexist/100,producing:producing/100})
  }
  return out
}
function build(study){
  assert(['joint','captain','lease','crown','atlas','picket'].includes(study))
  const {rows}=require('./'+study+'-results.json')
  const jobs=require('./'+study+'-lock.json')
  const series=[]
  for(const job of jobs){
    const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'results',job.id+'.json.gz'))))
    assert(d.complete&&d.recorded===20000&&d.engine==='4.4.3')
    assert.equal(d.seed,job.seed)
    assert.equal(d.rotation,job.rotation)
    for(const [seat,p]of d.players.entries()){
      const ref=rows.find(r=>r.seed===job.seed&&r.rotation===job.rotation&&r.seat===seat)
      assert.equal(ref.version,p.version)
      const steps=slices(d,seat)
      for(const [key,v]of [['del',ref.delivered],['upgrades',ref.upgrades],['military',ref.military]])
        assert.equal(steps.reduce((n,r)=>n+r[key],0),v)
      assert.equal(steps[3].net/5000,ref.tail)
      series.push({seed:d.seed,rotation:d.rotation,seat,version:p.version,room:d.rooms[p.room],steps})
    }
  }
  assert.equal(series.length,32)
  return series
}
if(require.main===module){
  const study=process.argv[2]||'joint'
  const data=build(study)
  fs.writeFileSync(path.join(__dirname,study+'-quarters.json'),JSON.stringify(data,null,2)+'\n')
}
module.exports={slices,build}

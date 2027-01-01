'use strict'
// Offline only. Use cumulative counters for flows, 50-tick samples for presence.
const assert=require('node:assert/strict')
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path')
const {income}=require('../engine/score.cjs')
// Per-room harvest is cumulative. A rival working in the same room may be
// using another source, so keep overlap separate from any claim of damage.
function harvestByRoom(before,end,i,total){
  if(before)assert.equal(before.length,end.length)
  const count=(player,k)=>(end[player].rooms[k]||0)-(before?.[player].rooms[k]||0)
  const sites=Object.keys(end[i].rooms).map(room=>{
    const own=count(i,room)
    const others=end.reduce((n,_,j)=>n+(j===i?0:count(j,room)),0)
    assert(own>=0&&others>=0)
    return {room,own,others}
  }).filter(r=>r.own>0).sort((a,b)=>b.own-a.own||(a.room<b.room?-1:a.room>b.room?1:0))
  assert.equal(sites.reduce((s,r)=>s+r.own,0),total)
  return sites
}
function slices(d,i,detail=false){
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
    if(detail){
      for(const kind of ['spawn','build','repair','tower'])r[kind]=delta(f=>f.cost[i][kind])
      assert.equal(r.home+r.del-r.spawn-r.build-r.repair-r.tower,r.net)
      assert(r.military<=r.spawn)
      r.ext=now.ledger[i].extensionValue/3000
    }
    assert(Object.values(r).every(Number.isFinite))
    const sites=harvestByRoom(old?.scores,now.scores,i,r.remote)
    out.push({...r,miners:miners/100,occupied:occupied/100,coexist:coexist/100,producing:producing/100,sites})
  }
  return out
}
function build(study){
  assert(['joint','captain','lease','crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(study))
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
      const steps=slices(d,seat,['masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(study))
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
module.exports={slices,build,harvestByRoom}

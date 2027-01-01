'use strict'
// Post-match only. Seat assignment and the other sides' source records are
// deliberately absent from player code.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {read}=require('../engine/score.cjs'),{score}=require('./fitness.cjs')
const average=(rs,f)=>rs.reduce((s,r)=>s+f(r),0)/rs.length
function split(rs){
  assert.equal(rs.length,16)
  const mean=average(rs,r=>r.growth)
  const ss=average(rs,r=>(r.growth-mean)**2)
  if(ss===0)return null
  const axes=['seat','version','rotation'],shares={}
  for(const k of axes){
    const names=[...new Set(rs.map(r=>r[k]))]
    assert.equal(names.length,4)
    shares[k]=average(names,t=>{
      const group=rs.filter(r=>r[k]===t)
      assert.equal(group.length,4)
      for(const key of axes)if(key!==k)assert.equal(new Set(group.map(r=>r[key])).size,4)
      return (average(group,r=>r.growth)-mean)**2
    })/ss
  }
  const rem=1-shares.seat-shares.version-shares.rotation
  assert(rem>=-1e-9)
  return {...shares,residual:Math.max(0,rem)}
}
function build(study){
  assert(['captain','joint','lease','growth','reinvest','expansion','challenge','defend','crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(study))
  const league=['challenge','defend'].includes(study)
  const root=league?path.join(__dirname,'../four'):__dirname
  const jobs=require(path.join(root,study+(league?'.':'-')+'lock.json'))
  return [...new Set(jobs.map(j=>j.seed))].map(seed=>{
    const rows=[]
    for(const job of jobs.filter(r=>r.seed===seed)){
      const d=read(path.join(root,'results',job.id+'.json.gz'))
      assert(d.complete&&d.engine==='4.4.3'&&d.limit===20000&&d.recorded===d.limit)
      assert.deepEqual(d.league.normalized,job.normalized)
      assert.deepEqual(d.roles,job.roles)
      assert.equal(d.rotation,job.rotation)
      assert.equal(d.seed,seed)
      const samples=d.frames.at(-1).scores
      for(const [i,p]of d.players.entries()){
        const {growth,delivered,version}=score(d,i),q=samples[i]
        assert.equal(version,job.versions[job.roles.indexOf(i)])
        assert.equal(Object.values(q.rooms).reduce((s,x)=>s+x,0),q.remoteHarvest)
        rows.push({seat:i,version,rotation:d.rotation,room:d.rooms[p.room],watch:d.roles.indexOf(i),
          growth,home:q.harvest-q.remoteHarvest,away:q.remoteHarvest,delivered,ore:q.rooms})
      }
    }
    const seats=[0,1,2,3].map(seat=>{
      const rs=rows.filter(r=>r.seat===seat)
      const wins=rs.filter(r=>rows.every(t=>t===r||t.rotation!==r.rotation||t.growth<r.growth))
      assert.equal(new Set(rs.map(r=>r.room)).size,1)
      const avg=k=>average(rs,r=>r[k])
      const sources=[...new Set(rs.flatMap(r=>Object.keys(r.ore)))].map(room=>({
        room,own:average(rs,r=>r.ore[room]||0),
        rivals:rows.filter(r=>r.seat!==seat).reduce((s,r)=>s+(r.ore[room]||0),0)/4
      })).sort((a,b)=>b.own-a.own)
      return {seat,room:rs[0].room,wins:wins.length,growth:avg('growth'),home:avg('home'),away:avg('away'),
        delivered:avg('delivered'),sources,legs:rs.map(({rotation,watch,version,growth})=>({rotation,watch,version,growth}))}
    })
    return {study,seed,shares:split(rows),seats}
  })
}
if(require.main===module){
  const study=process.argv[2],data=build(study)
  for(const {seed,shares,seats}of data)console.log(seed,shares,seats.map(s=>[s.room,s.wins,s.growth]))
  fs.writeFileSync(path.join(__dirname,study+'-seats.json'),JSON.stringify(data,null,2)+'\n')
}
module.exports={build,split}

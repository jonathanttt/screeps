'use strict'
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path')
const assert=require('node:assert/strict')
function gaps(d,i){
 const {frames,rooms,controllers,players}=d
 const s={version:players[i].version,seed:d.seed,rotation:d.rotation,seat:i,events:[],
  held:0,single:0,double:0,unattended:0,heldHarvest:0,remote:frames.at(-1).scores[i].remoteHarvest,
  breaks:0,returned:0,reclaim:0,dry:0,paidClaim:frames.at(-1).switchI.league[i].parts.claim||0}
 for(let k=1;k<frames.length;k++){
  const a=frames[k-1],b=frames[k]
  assert.equal(b.tick,50*k)
  const holder=b.holders
  for(let r=0;r<rooms.length;r++){
   if(holder[r]===i){
    const [x,y]=controllers[r]
    const c=b.creeps.filter(c=>c[0]===i&&c[1]===r&&c[4]==='rv'&&Math.max(Math.abs(c[2]-x),Math.abs(c[3]-y))<=1)
    s.held++
    if(c.length===1)s.single++
    else if(!c.length)s.unattended++
    else s.double++
    s.heldHarvest+=(b.scores[i].rooms[rooms[r]]||0)-(a.scores[i].rooms[rooms[r]]||0)
   }else if(a.holders[r]===i&&k+12<frames.length){
    // Require preceding production and a full 600-tick follow-up.
    const ore=x=>x.scores[i].rooms[rooms[r]]||0
    if(ore(a)-ore(frames[Math.max(0,k-5)])<500)continue
    s.breaks++
    const next=frames.slice(k+1,k+13)
    const j=next.findIndex(x=>x.holders[r]===i)
    s.events.push({tick:b.tick,room:rooms[r],index:r,delay:j<0?null:(j+1)*50,
      before:ore(a)-ore(frames[Math.max(0,k-5)]),after:ore(next.at(-1))-ore(b)})
    if(j>=0)s.returned++
    if(next.some(x=>x.holders[r]!==i&&x.holders[r]!==-1))s.reclaim++
    if(ore(next.at(-1))-ore(b)<500)s.dry++
   }
  }
 }
 return s
}
function collect(name){
 assert(['joint','captain','lease','crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(name))
 return require('./'+name+'-lock.json').flatMap(job=>{
  const d=JSON.parse(z.gunzipSync(fs.readFileSync(path.join(__dirname,'results',job.id+'.json.gz'))))
  assert(d.complete&&d.recorded===20000&&d.engine==='4.4.3')
  assert.equal(d.seed,job.seed)
  assert.equal(d.rotation,job.rotation)
  assert.deepEqual(d.league.normalized,job.normalized)
  assert.deepEqual(d.league.roles,job.roles)
  return job.roles.map((i,k)=>{
    assert.equal(d.players[i].version,job.versions[k])
    return gaps(d,i)
  })
 })
}
function summary(rows){
 return Array.from(new Set(rows.map(r=>r.version))).map(version=>{
 const group=rows.filter(r=>r.version===version)
 const sum=k=>group.reduce((s,r)=>s+r[k],0)
 const keys=['held','single','double','unattended','heldHarvest','remote','breaks','returned','reclaim','dry','paidClaim']
 const delays=group.flatMap(r=>r.events.map(e=>e.delay)).filter(Number.isFinite).sort((a,b)=>a-b)
 assert.equal(delays.length,sum('returned'))
 const mid=delays.length>>1
 const median=delays.length?(delays[mid]+delays[(delays.length-1)>>1])/2:null
 return Object.fromEntries([['version',version],['median',median],...keys.map(k=>[k,sum(k)])])
 })
}
module.exports={gaps,collect,summary}
if(require.main===module){
 const name=process.argv[2]||'joint',rows=collect(name),totals=summary(rows)
 console.table(totals)
 fs.writeFileSync(path.join(__dirname,name+'-coverage.json'),JSON.stringify({totals,rows},null,2)+'\n')
}

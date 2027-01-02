'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {file,horizon}=require('./convert-run.cjs'),{root}=require('./conversion.cjs')
const {summarize}=require('./convert-report.cjs'),{patch}=require('./convert-build.cjs')
const {hash}=require('../four/map.cjs')
const arms=['ClearLong','Again','Stand','Contest']
function plan(index,slot=10000){
  assert([10000,12000].includes(slot))
  const {r,job}=require('./pursuit.cjs').build(index,'Long')
  const base=path.join(root,'seat'+index,String(slot)),meta=require(base+'.meta.json')
  const bytes=fs.readFileSync(base+'.json')
  assert.equal(require('./fork-collect.cjs').hash(bytes),meta.digest)
  assert.equal(meta.seat,job.seat)
  assert.equal(job.index,index)
  const db=JSON.parse(bytes),get=n=>db.collections.find(c=>c.name===n).data
  const players=r.players.map((u,i)=>{
    const code=get('users.code').filter(c=>hash(c.modules)===job.hashes[i])
    assert.equal(code.length,1)
    const start=get('users').find(x=>x._id===code[0].user).gcl
    assert(Number.isFinite(start))
    return {version:i===job.seat?'candidate':u.version,start}
  })
  const specs=arms.map(arm=>({arm,index,seed:job.seed,home:job.home,seat:job.seat,slot,horizon,
    digest:meta.digest,code:hash(patch(r.modules[job.seat],arm))}))
  assert.equal(specs[0].code,specs[1].code)
  assert.equal(new Set(specs.map(s=>s.code)).size,3)
  return {index,slot,home:job.home,seat:job.seat,players,specs}
}
function tasks(variants,slot=10000){
  assert([10000,12000].includes(slot))
  assert(variants.length&&variants.every(a=>arms.includes(a)))
  return variants.flatMap(arm=>[5,7].map(i=>({script:'convert-run.cjs',key:(slot===10000?'Sortie-':'LateSortie-')+i+'-'+arm,
    args:[i,slot,arm],done:file(i,slot,arm)})))
}
function read(p,players){
  const raw=JSON.parse(fs.readFileSync(file(p.index,p.slot,p.arm)))
  const row=summarize(raw,p),{sortie}=raw
  assert.equal(sortie.paid,sortie.born*200)
  assert(sortie.paid<=row.stats.army)
  if(p.arm==='Stand')assert.equal(sortie.born,0)
  const results=raw.frames.at(-1).stats.map((r,i)=>({...players[i],up:r.upgrades,final:players[i].start+r.upgrades,
    delivered:r.delivered,net:r.net,lost:r.lost,army:r.army,spawn:r.spawn}))
  const self=results[p.seat],others=results.filter((_,i)=>i!==p.seat)
  const before=others.slice().sort((a,b)=>b.start-a.start)[0],after=others.slice().sort((a,b)=>b.final-a.final)[0]
  return {arm:p.arm,code:p.code,initial:row.initial,self,others,sortie,
    leaderAtStart:before.version,leaderAtEnd:after.version,gap:self.final-after.final,initialGap:self.start-before.start}
}
function compare(rows){
  const a=rows.find(v=>v.arm==='ClearLong'),b=rows.find(v=>v.arm==='Again')
  if(!a||!b)return []
  const delta=(x,y,z)=>({change:x-(y+z)/2,spread:Math.abs(y-z)})
  return rows.filter(v=>v!==a&&v!==b).map(v=>{
    const out={arm:v.arm,gap:delta(v.gap,a.gap,b.gap)}
    for(const k of ['up','net','delivered','lost','army','spawn'])out[k]=delta(v.self[k],a.self[k],b.self[k])
    return out
  })
}
function report(partial=false,slot=10000){
  return [5,7].map(index=>{
    const {home,specs,players}=plan(index,slot)
    const rows=specs.filter(s=>!partial||fs.existsSync(file(s.index,slot,s.arm))).map(s=>read(s,players))
    assert(rows.every(r=>r.initial===rows[0].initial))
    return {index,home,seed:specs[0].seed,slot,horizon,digest:specs[0].digest,rows,comparison:compare(rows)}
  })
}
if(require.main===module){
  const opts=process.argv.slice(2)
  const late=opts[0]==='late'
  if(late)opts.shift()
  const slot=late?12000:10000
  if(opts[0]==='run')require('./fork-queue.cjs').queue(tasks(opts.slice(2),slot),1,+opts[1]).catch(e=>{console.error(e);process.exitCode=1})
  else{
    const partial=opts.includes('--partial'),result=report(partial,slot)
    if(!partial)fs.writeFileSync(path.join(__dirname,late?'sortie-late.json':'sortie-results.json'),JSON.stringify(result)+'\n')
    for(const g of result)for(const r of g.rows)
      console.log(g.home,r.arm,r.sortie.paid,r.sortie.onCivilian,r.self.army,r.self.net,r.self.up,r.self.lost,r.leaderAtEnd,r.gap-r.initialGap)
  }
}
module.exports={plan,tasks,read,compare,report}

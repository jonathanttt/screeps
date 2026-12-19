'use strict'
// Train on one historical seed. Candidate identities and scoring never read
// the held-out seed list or any files produced by blind runs.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const plan=require('../plan.cjs')
const seed=906579,start=13000,end=18000,interval=50,elapsed=end-start
const candidates=Object.keys(plan.configs)
const read=file=>JSON.parse(fs.readFileSync(file))
const file=name=>path.join(__dirname,name)
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
const replayFile=v=>file('../runs/short-'+v+'-'+seed+'/results/'+seed+'-open.json')
const baselineFile=file('baseline.json'),rankingFile=file('shortlist.json')
const reference={file:'906579-v14-e28e1116fc.bin',git:'e28e1116fc9052e5e1b67b5d7c0a7c9e722dec8d'}
const scoreFields=['rcl','progress','harvested','upgrades','spent','bank','alive','carried','remoteHarvest','returned','stored','build','repair']
function validate(r,v){
  assert.equal(r.seed,seed)
  assert.equal(r.variant??r.version,v)
  assert.equal(r.mode,'open')
  assert.equal(r.engine,'4.3.4')
  assert.equal(r.processor,'4.4.3')
  if(v==='v14b')assert(r.end>=end)
  else assert.equal(r.end,end)
  const game=plan.prepare(seed,'open',v)
  for(const k of ['rooms','terrain','controllers','coords','exits'])assert.deepEqual(r[k],game.world[k],k)
  const hashes=game.modules.map(b=>Object.fromEntries(Object.entries(b).map(([k,s])=>[k,sha(s)])))
  assert.deepEqual(r.moduleHashes,hashes)
  assert.equal(r.players.length,2)
  for(const [i,p] of r.players.entries()){
    assert.equal(p.room,i?8:0)
    assert.equal(p.target,game.players[i].target)
    assert.deepEqual(p.spawn,game.players[i].spawn)
    for(const level of [2,3,4]){
      const first=r.frames.find(f=>f.scores[i].rcl===level)
      assert(first&&first.tick<=start,'RCL '+level+' unavailable by T'+start)
      assert.equal(first.tick,p.milestones['rcl'+level])
    }
  }
  return sha(JSON.stringify(hashes))
}
function opening(r){
  // Compare each seat's own, fully observed 50-tick scores through RCL 4.
  // The promotion tick itself is also recorded by the benchmark.
  return r.players.map(({milestones:m},i)=>{
    const rows=r.frames.filter(f=>f.tick<=m.rcl4&&(f.tick%interval===0||f.tick===m.rcl4))
    assert.equal(rows.length,Math.ceil(m.rcl4/interval))
    const samples=rows.map(f=>[f.tick,...scoreFields.map(k=>{
      const value=f.scores[i][k]
      assert(Number.isFinite(value),k)
      return value
    })])
    return {rcl2:m.rcl2,rcl3:m.rcl3,rcl4:m.rcl4,samples:rows.length,sha256:sha(JSON.stringify(samples))}
  })
}
function windowFor(r,i){
  const j=r.players[i].room
  const frames=r.frames.filter(f=>f.tick>=start&&f.tick<=end&&f.tick%interval===0)
  assert.equal(frames.length,elapsed/interval+1)
  let gap=0,span=0,pile=0,last=null
  for(const [index,f] of frames.entries()){
    assert.equal(f.tick,start+index*interval)
    const s=f.scores[i]
    assert.equal(s.tick,f.tick)
    if(last){
      for(const k of ['upgrades','harvested','spent'])assert(Number.isSafeInteger(s[k])&&s[k]>=last[k])
      span=s.upgrades===last.upgrades?span+interval:0
      gap=Math.max(gap,span)
      for(const [x,y,n] of f.rooms[j].piles){
        if(r.coords[j].some(([a,b])=>Math.max(Math.abs(a-x),Math.abs(b-y))<=1))pile+=n
      }
    }
    last=s
  }
  const first=frames[0].scores[i]
  const up=last.upgrades-first.upgrades
  return {side:i?'SE':'NW',up,rate:up/elapsed,harvested:last.harvested-first.harvested,
    spent:last.spent-first.spent,pile:pile*interval/elapsed,gap}
}
function score(seats){
  const [x,y]=seats.map(s=>s.up)
  // 60% mean + 40% worst seat. Keep integer units until the final division.
  return (3*(x+y)+4*Math.min(x,y))/(10*elapsed)
}
function summary(r,variant){
  const moduleHash=validate(r,variant)
  const seats=[windowFor(r,0),windowFor(r,1)]
  const config=plan.configs[variant]??null
  return {variant,config,score:score(seats),seats,moduleHash}
}
function compare(a,b){
  const worst=o=>Math.max(...o.seats.map(s=>s.gap))
  const cost=o=>o.seats.reduce((n,s)=>n+s.spent,0)
  return b.score-a.score||worst(a)-worst(b)||cost(a)-cost(b)||(a.variant<b.variant?-1:a.variant>b.variant?1:0)
}
function baseline(site){
  const b=fs.readFileSync(path.join(site,'v14',reference.file))
  const hash=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
  assert.equal(hash,reference.git)
  const r=JSON.parse(z.gunzipSync(b))
  return {seed,start,end,reference,opening:opening(r),baseline:summary(r,'v14b')}
}
function rank(){
  const ref=read(baselineFile)
  assert.deepEqual([ref.seed,ref.start,ref.end,ref.reference],[seed,start,end,reference])
  const ranking=candidates.map(v=>{
    const r=read(replayFile(v))
    const trial=summary(r,v)
    assert.deepEqual(opening(r),ref.opening,v+' opening differs from V14b')
    return trial
  }).sort(compare)
  return {...ref,winners:ranking.slice(0,2).map(o=>o.variant),ranking}
}
function check(result){
  const ref=read(baselineFile)
  assert.deepEqual(result,{...ref,winners:result.winners,ranking:result.ranking})
  assert.deepEqual(result.ranking.map(o=>o.variant).sort(),[...candidates].sort())
  for(const o of result.ranking){
    assert.deepEqual(o.config,plan.configs[o.variant])
    assert.deepEqual(o.seats.map(s=>s.side),['NW','SE'])
    for(const s of o.seats){
      assert.equal(s.rate,s.up/elapsed)
      assert(s.gap>=0&&s.gap<=elapsed&&s.gap%interval===0)
    }
    assert.equal(score(o.seats),o.score)
  }
  const ordered=[...result.ranking].sort(compare)
  assert.deepEqual(ordered,result.ranking)
  assert.deepEqual(result.winners,ordered.slice(0,2).map(o=>o.variant))
  return result
}
const write=(f,obj)=>fs.writeFileSync(f,JSON.stringify(obj,null,2)+'\n')
function main(args){
  if(args[0]==='--baseline'){
    assert.equal(args.length,2)
    const ref=baseline(args[1])
    if(fs.existsSync(baselineFile))assert.deepEqual(read(baselineFile),ref)
    else write(baselineFile,ref)
    console.log('Verified historical V14b opening and score',ref.baseline.score)
    return
  }
  assert(!args.length||args.length===1&&['--verify','--summary'].includes(args[0]))
  const result=check(args[0]==='--summary'?read(rankingFile):rank())
  if(args.length||fs.existsSync(rankingFile))assert.deepEqual(result,read(rankingFile))
  else write(rankingFile,result)
  for(const o of [result.baseline,...result.ranking])console.log(o.variant,o.score,...o.seats.map(s=>s.rate))
  console.log('Finalists',...result.winners)
}
if(require.main===module)main(process.argv.slice(2))
module.exports={rank,check,baseline,opening,score,compare,windowFor,summary}

'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const z=require('node:zlib')
const {check}=require('./draw.cjs')
const {gitHash}=require('../v13/pack.cjs')
const {opening}=require('./policy/rank.cjs')
const sum=a=>a.reduce((x,y)=>x+y,0)
const avg=a=>a.length?Number((sum(a)/a.length).toFixed(3)):null
function results(rows,lim=30000){
  const n=rows.length
  const seats=rows.flat()
  assert.equal(seats.length,n*2)
  const passed=s=>s.rcl5!=null&&s.rcl5<lim
  const before=seats.filter(passed).length
  const both=rows.filter(row=>row.every(passed)).length
  const first=seats.map(s=>s.first10k).filter(Boolean)
  const early=k=>avg(first.map(s=>s[k]).filter(Number.isFinite))
  return {before,inclusive:seats.filter(s=>s.rcl5!=null&&s.rcl5<=lim).length,
    both,seatTarget:before>=18,pairedTarget:both>=9,
    meanCapped:avg(seats.map(s=>Math.min(lim,s.rcl5??lim))),missing:sum(seats.map(s=>s.missing)),
    windows:first.length,harvest:early('harvest'),returnRate:early('haul'),upgrade:early('upgrade'),spawn:early('spawn'),
    ground:early('mineGround'),emptyPct:early('emptyPct')}
}
function compare(a,b){
  if(a.rcl5==null&&b.rcl5==null)return 'neither'
  if(a.rcl5===b.rcl5)return 'tie'
  return (a.rcl5??Infinity)<(b.rcl5??Infinity)?'first':'second'
}
function read(dir,entry){
  assert.match(entry.path,/^[0-9]+-[a-d]-[a-f0-9]+\.bin$/)
  const b=fs.readFileSync(path.join(dir,entry.path))
  assert.equal(gitHash(b),entry.hash)
  return JSON.parse(z.gunzipSync(b))
}
function audit(dir){
  const {seeds,variants}=check()
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
  assert.equal(Object.keys(manifest).length,seeds.length)
  const pairs={first:0,second:0,tie:0,neither:0}
  const same4=[],prefix=[]
  for(const seed of seeds){
    const [a,b]=variants.map(v=>manifest[seed][v])
    assert.equal(a.worldHash,b.worldHash)
    const [x,y]=[a,b].map(entry=>read(dir,entry))
    const clip=r=>r.frames.filter(f=>f.tick<=Math.min(...r.players.map(p=>p.milestones.rcl3??30000))&&f.tick%50===0)
    assert.deepEqual(clip(x),clip(y),'Different shared opening '+seed)
    const [l,r]=[x,y].map(o=>o.players.every(p=>p.milestones.rcl4)?opening(o):[null,null])
    for(const i of [0,1]){
      const first=a.summary[i],second=b.summary[i]
      assert.deepEqual([first.rcl2,first.rcl3],[second.rcl2,second.rcl3])
      same4.push(first.rcl4!=null&&first.rcl4===second.rcl4)
      prefix.push(Boolean(l[i])&&l[i].sha256===r[i]?.sha256)
      pairs[compare(first,second)]++
    }
  }
  // Exploratory split observed after the blind runs. It does not affect ranking.
  const split=13000
  const byRcl4=Object.fromEntries(variants.map(v=>{
    const seats=seeds.flatMap(s=>manifest[s][v].summary)
    const count=xs=>({seats:xs.length,passed:xs.filter(s=>s.under30000===1).length})
    const early=s=>s.rcl4!=null&&s.rcl4<split
    return [v,{before:count(seats.filter(early)),laterOrMissing:count(seats.filter(s=>!early(s)))}]
  }))
  return {variants,pairedSeats:seeds.length*2,identicalThroughRCL4:prefix.filter(Boolean).length,
    exploratory:{split,byRcl4},
    equalRCL4Times:same4.filter(Boolean).length,pairs,
    scores:Object.fromEntries(variants.map(v=>[v,results(seeds.map(s=>manifest[s][v].summary))]))}
}
if(require.main===module){
  const result=audit(process.argv[2])
  const file=path.join(__dirname,'outcome.json')
  if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n')
  else assert.deepEqual(result,JSON.parse(fs.readFileSync(file)))
  console.log(result)
}
module.exports={results,compare,audit}

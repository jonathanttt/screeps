'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read,income}=require('../engine/score.cjs')
const {measures}=require('../../v22/publish.cjs')
const {load,validate}=require('../four/publish.cjs')
const jobs=require('./plan.json')
const file=(...p)=>path.join(__dirname,...p)
const round=n=>Number.isFinite(n)?Math.round(n*100)/100:null
function windowStats(d,from,to){
  const i=d.league.roles[0],a=d.frames[from/50],b=d.frames[to/50],delta=(k,t)=>b[k][i][t]-a[k][i][t]
  const orders=d.orders.filter(o=>o.tick>from&&o.tick<=to&&o.tag==='escort')
  const paid=k=>b.account.sides[i][k]-a.account.sides[i][k]
  const work=delta('cost','workTicks'),empty=delta('cost','emptyWork')
  const dx=d.diagnostic,ep=dx.episodes.filter(x=>x.tick>from&&x.tick<=to)
  const waits=ep.filter(e=>e.credit&&e.credit<=to).map(e=>e.delay).sort((x,y)=>x-y)
  const median=waits.length?(waits[Math.floor(waits.length/2)]+waits[Math.floor((waits.length-1)/2)])/2:null
  // Same exposure window even if a worker was attacked near the endpoint.
  const eligible=ep.filter(e=>e.tick<=to-300)
  return {from,to,harvest:delta('scores','remoteHarvest'),delivered:delta('flow','delivered'),
    net:round((income(b,i)-income(a,i))/(to-from)),upgrade:delta('scores','upgrades'),
    work,empty,emptyPct:work?round(100*empty/work):null,building:delta('cost','build'),
    deaths:delta('ledger','attackDeaths'),escorts:orders.length,cheap:orders.filter(o=>o.cost===200).length,
    escortCost:paid('escortCost'),raidCost:paid('raidCost'),
    switches:delta('scores','switches'),episodes:ep.length,recovered:waits.length,median,
    measured300:eligible.length,restored300:eligible.filter(e=>e.delay!=null&&e.delay<=300).length}
}
function audit(d,job){
  validate(job,d,true)
  const dx=d.diagnostic,s=d.league.roles[0],p=d.players[s]
  assert.equal(dx.ticks,job.ticks)
  assert.equal(d.frames.length,1+job.ticks/50)
  const actual=new Map(dx.hiring.map(([t,k,id,price])=>[id,price]))
  const escorts=d.orders.filter(o=>o.tag==='escort')
  const funded=dx.bids.filter(x=>x.tag==='escort')
  assert.deepEqual(funded.map(r=>r.name),escorts.map(r=>r.name))
  assert(funded.every(o=>o.recent+o.cost<=o.global&&!o.reject))
  const paid=funded.filter(o=>actual.get(o.name)===o.cost)
  const mismatch=escorts.filter(o=>actual.get(o.name)!==o.cost).map(o=>o.name)
  const v=measures(d.frames,d.frames.length-1,s)
  const r={name:p.version,frames:d.frames.length,firstHeal:dx.first.heal??null,ext4:dx.first.ext4??null,
    extensions:d.frames.at(-1).structures.filter(v=>v[0]===p.room&&v[3]==='extension').length,
    rcl3:p.milestones.rcl3??null,rcl4:p.milestones.rcl4??null,upgrade:v.upgrades,score:v.score,delivered:v.delivered,
    mid:windowStats(d,5000,8000),late:windowStats(d,8000,10000),allPressure:windowStats(d,5000,10000),
    segments:dx.segments,orders:funded.length,confirmed:paid.length,mismatch,
    override:funded.filter(o=>o.braking&&o.urgent).length,
    excess:funded.filter(o=>o.cost+o.paid>o.allowance).length}
  return r
}
function verify(d,original){
  assert(original&&original.recorded>=d.limit)
  const keys=['scores','flow','cost','ledger','account','creeps','structures','holders']
  for(const [k,f] of d.frames.entries()){
    const old=original.frames[k]
    assert.equal(old.tick,f.tick)
    for(const field of keys)if(JSON.stringify(f[field])!==JSON.stringify(old[field]))return {same:false,tick:f.tick,field}
  }
  return {same:true,frames:d.frames.length,fields:keys}
}
function show(){
  const rows=[]
  let baseline
  for(const j of jobs){
    const f=file('results',j.id+'.json.gz')
    if(!fs.existsSync(f))continue
    const d=read(f),row=audit(d,j)
    if(row.name==='Base')baseline=verify(d,load(require('../evolve/final.json').jobs[2],file('../evolve')))
    rows.push(row)
    fs.writeFileSync(file('scratch',row.name+'-trace.json'),JSON.stringify(d.diagnostic))
    const orders=d.diagnostic.bids.filter(o=>o.tag==='escort')
    if(orders.length){
      const keys=Object.keys(orders[0])
      fs.writeFileSync(file('scratch',row.name+'-escort.csv'),[keys.join(','),...orders.map(o=>keys.map(k=>o[k]).join(','))].join('\n')+'\n')
    }
  }
  console.log('baseline',baseline)
  console.table(rows.map(r=>({name:r.name,ext4:r.ext4,heal:r.firstHeal,rcl3:r.rcl3,g:r.score,
    ...r.late})))
  if(rows.length===jobs.length){
    assert(baseline?.same,'Do not publish a changed control')
    fs.writeFileSync(file('comparison.json'),JSON.stringify({baseline,rows},null,2)+'\n')
  }
  return {baseline,rows}
}
if(require.main===module)show()
module.exports={windowStats,audit,verify,show}

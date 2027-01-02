'use strict'
// The attack test is a continuation. Its economics must start at zero,
// not at the host game's cumulative score. Keep each repeat as a row.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
function season(rows){
  const {sample}=require('./reach-report.cjs')
  const {read}=require('../engine/score.cjs'),{file}=require('./pursuit.cjs')
  return rows.map(r=>{
    const j=require('./pursuit-Guard-lock.json').find(x=>x.index===r.index)
    const d=read(file(j.id))
    const roles=d.players.map(p=>p.version)
    assert.equal(roles[j.seat],'Guard')
    const times=[0,4000,8000,14000,20000]
    const intervals=times.slice(1).map((end,k)=>{
      const start=times[k]
      const sides=roles.map((name,i)=>{
        const earlier=start?sample(d,i,start):null
        const later=sample(d,i,end)
        const delta=key=>later[key]-(earlier?.[key]??0)
        const l=d.frames[end/50].ledger[i]
        return {name,delivered:delta('delivered'),local:delta('local'),mined:delta('mined'),
          army:delta('military'),net:delta('net'),up:delta('upgrades'),lost:delta('lost'),
          cap:300+l.extensionValue/60,score:later.score}
      })
      return {start,end,sides:sides.sort((a,b)=>b.score-a.score)}
    })
    const us=intervals.map(x=>x.sides.find(s=>s.name==='Guard'))
    for(const k of ['delivered','up','army','net'])assert.equal(us.reduce((a,s)=>a+s[k],0),r.after[k])
    assert.equal(us.at(-1).score,r.after.score)
    return {index:j.index,intervals}
  })
}
function branches(index){
  const after=require('./after.cjs').compare(index)
  const unlock=index===3?require('./unlock.cjs').compare(index):null
  const {job,r}=require('./pursuit.cjs').build(index,'Guard')
  assert.equal(after.length,4)
  if(index===3)assert.equal(unlock.length,4)
  const {seat}=job
  const games=after.map(d=>{
    const {sides,stats}=d
    for(const s of sides)for(const o of s.orders)assert.equal(o.cost,200)
    const actors=sides.map((s,i)=>({...s,paid:s.orders.reduce((n,o)=>n+o.cost,0),...stats[i]}))
    const us=actors[seat]
    assert(us.army>=us.paid)
    const peak=Math.max(...stats.filter((s,i)=>i!==seat).map(s=>s.upgrades))
    return {arm:d.arm,digest:d.digest,code:d.code,contact:d.contact,peak,actors}
  })
  return {index,seat,home:job.home,seed:job.seed,versions:r.players.map(p=>p.version),unlock,games}
}
if(require.main===module){
  const d=branches(3)
  d.second=branches(7)
  d.season=season(require('./guard-report.cjs').report(false))
  fs.writeFileSync(path.join(__dirname,'combat-results.json'),JSON.stringify(d)+'\n')
  console.table(d.unlock.map(r=>[r.arm,r.gate.earlyEnergy,r.gate.unlocked,r.firstMedic,r.delivered,r.net,r.upgrades,r.bestUpgrade]))
  console.table(d.games.map(r=>[r.arm,r.actors.map(s=>s.orders.length).join('/'),r.actors.map(s=>s.damage).join('/'),r.actors[d.seat].net,r.actors[d.seat].upgrades,r.peak]))
}
module.exports={branches,season}

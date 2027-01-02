'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {arms,file}=require('./marshal-run.cjs')
const {hash}=require('../four/map.cjs'),pursuit=require('./pursuit.cjs')
const {check,row}=require('./sentry-report.cjs')
const {slot,horizon}=require('./sentry-run.cjs')
function read(index,mode){
  if(index!==7){
    if(mode==='Original')return require(require('./sentry-run.cjs').file(index,'Medic'))
    if(index===3&&mode==='Raid')return require('./scratch/charter/seat3/14000-Retest-Raid.json')
    if(index===4&&['Raid','Cover'].includes(mode))return require('./scratch/charter/seat4/14000-Slot-'+mode+'.json')
  }
  return require(file(index,mode))
}
function report(index){
  const {r,job}=pursuit.build(index,'Charter')
  const base=read(index,'Original'),s=job.seat
  const d=require('../engine/score.cjs').read(pursuit.file(job.id))
  assert.equal(base.index,index)
  assert.equal(base.seat,s)
  assert.equal(base.seed,job.seed)
  const initial=base.players.map((_,i)=>require('./reach-report.cjs').sample(d,i,slot).score)
  const opponents=job.roles.slice(0,3)
  const top=scores=>opponents.slice().sort((a,b)=>scores[b]-scores[a])[0]
  const leader=top(initial)
  const m=require('./sentry.cjs').patch(r.modules[s],'Medic')
  const list=['Original','Cover','Raid',...arms].map(mode=>{
    const data=read(index,mode)
    check(base,data)
    assert.equal(data.code,hash(require('./spawn-slot.cjs').patch(m,mode)))
    const a=row(data,leader)
    const terminal=initial.map((v,i)=>v+row(data,i).them.growth)
    const rival=top(terminal)
    const events=data.decisions||[]
    if(arms.includes(mode)){
      const raids=events.filter(o=>o.winner==='raid')
      assert.equal(raids.length,data.births.length)
      assert.deepEqual(raids.map(o=>[o.tick-slot,o.target,o.cost]),data.births.map(o=>[o.t,o.target,o.price]))
      assert.equal(new Set(events.map(o=>o.tick)).size,events.length)
    }
    const contests=events.filter(o=>o.raid&&o.guard)
    return {mode,code:data.code,margin:a.margin,leaderEnd:base.players[rival],
      endGap:terminal[s]-terminal[rival],net:a.us.net,delivered:a.us.delivered,upgrades:a.us.upgrades,
      damage:a.damage,them:a.them.delivered,medics:a.medics,army:a.us.army,losses:a.us.lost,
      raids:data.births,contests}
  })
  return {index,seed:job.seed,digest:base.digest,slot,horizon,initialGap:initial[s]-initial[leader],leader:base.players[leader],list}
}
if(require.main===module){
  const rows=[3,4,7].map(report)
  fs.writeFileSync(path.join(__dirname,'marshal-results.json'),JSON.stringify(rows,null,2)+'\n')
  for(const r of rows)console.log(r.index,r.leader,r.list.map(o=>[o.mode,o.margin,o.net,o.army,o.contests.length,o.endGap]))
}
module.exports={report,read}

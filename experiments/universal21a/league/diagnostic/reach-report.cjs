'use strict'
// Compare matched starts, then compare the candidate against every live
// opponent. A lead against last week's replay alone does not qualify.
const path=require('node:path'),assert=require('node:assert/strict')
const {validate}=require('../four/publish.cjs')
const {file}=require('./reach.cjs')
const {read,income}=require('../engine/score.cjs')
const {measures}=require('../../v22/publish.cjs')
const original=require('./anchor-lock.json')
const arms=['Anchor','Launch','Stride','Reach']
const times=[500,1000,1500,2000,2500,3000,3500,4000]
const avg=(a,k)=>a.reduce((n,x)=>n+x[k],0)/a.length
const total=(a,k)=>a.reduce((n,x)=>n+x[k],0)
function sample(d,i,t){
  const k=t/50,f=d.frames[k],s=f.scores[i],v=measures(d.frames,k,i)
  const lost=f.account.combat.reduce((n,row,p)=>n+(p===i?0:row[i].lostCost),0)
  const {decay,taken,poached,ground,transit}=f.flow[i]
  const {score,military,delivered,upgrades,spawn}=v
  const net=income(f,i),truck=f.cost[i].remoteCars
  const {build,repair,tower}=f.cost[i]
  const local=s.harvest-s.remoteHarvest,mined=s.remoteHarvest
  assert.equal(net,local+delivered-spawn-build-repair-tower-(f.cost[i].boostEnergy??0))
  assert.equal(t,f.tick)
  assert.equal(f.flow[i].harvested,mined)
  const row={t,net,score,local,mined,delivered,truck,military,lost,upgrades,spawn,build,repair,tower,decay,taken,poached,ground,transit}
  assert(Object.values(row).every(Number.isFinite))
  return row
}
function recovery(d,seat){
  const f=d.frames
  // Anchor is an existing 20k match, so explicitly truncate at T4000.
  // Use the end of the first 50-tick interval with an injured withdrawal.
  const k=f.slice(0,81).findIndex(a=>a.switchI.league[seat].anchor.relieved>0)
  if(k<0)return null
  const baseline=f[k].flow[seat].delivered
  const next=f.slice(k+1,81).find(a=>a.flow[seat].delivered>baseline)
  const after=k+10<=80?f[k+10].flow[seat].delivered-baseline:null
  return {t:f[k].tick,delay:next?next.tick-f[k].tick:null,after}
}
function analyze(d,j,ref){
  const seat=j.roles[3],variant=j.versions[3],home=d.rooms[d.players[seat].room]
  assert.deepEqual(j.roles,ref.roles)
  assert.equal(j.terrain,ref.terrain)
  assert.deepEqual(j.normalized.slice(0,3),ref.normalized.slice(0,3))
  const orders=(d.reachOrders||[]).filter(x=>x.seat===seat)
  const early=orders.filter(x=>x.early).length,fast=orders.filter(x=>x.fast).length
  const shift=orders.filter(x=>x.shift).length
  const stamp=key=>d.players[seat].milestones[key]
  const mining=stamp('remote'),delivery=stamp('firstReturn'),rcl2=stamp('rcl2')
  for(const t of [mining,delivery,rcl2])assert(Number.isInteger(t)&&t>0&&t<=4000)
  const credit=d.frames.slice(0,81).find(f=>f.flow[seat].delivered>0)?.tick??null
  const stages=times.map(t=>sample(d,seat,t))
  const tail=stages.at(-1).net-stages[4].net
  const peers=j.roles.slice(0,3).map(i=>({version:d.players[i].version,...sample(d,i,4000),
    tail:income(d.frames[80],i)-income(d.frames[50],i)}))
  const best=Math.max(...peers.map(x=>x.score)),end=stages.at(-1)
  return {variant,seed:j.seed,rotation:j.rotation,home,mining,delivery,credit,rcl2,early,fast,shift,tail,stages,peers,
    first:recovery(d,seat),gap:end.score-best,pct:100*(end.score/best-1),won:end.score>best,
    twenty:end.score*5>=best*6,orders:orders.filter(x=>x.early||x.shift||x.fast).map(x=>[x.tick,x.room,x.type,x.cost])}
}
function readArm(index,variant){
  const ref=original[index],base=variant==='Anchor'
  const j=base?ref:require('./reach-'+variant+'-lock.json').find(x=>x.index===index)
  const d=validate(j,read(base?path.join(__dirname,'results',j.id+'.json.gz'):file(j.id)),true)
  if(!base){
    assert.equal(j.home,d.rooms[d.players[j.seat].room])
    assert.deepEqual(j.hashes,d.players.map(p=>p.hash))
    assert(d.reachOrders.length)
  }
  return {summary:analyze(d,j,ref),start:d.players.map((x,i)=>[x.room,x.spawn,i===j.roles[3]?null:x.hash])}
}
function stats(rows){
  const end=rows.map(r=>r.stages.at(-1))
  const injured=rows.filter(r=>r.first?.after!=null).map(r=>r.first)
  return {variant:rows[0].variant,n:rows.length,wins:total(rows,'won'),twenty:total(rows,'twenty'),
    early:total(rows,'early'),fast:total(rows,'fast'),shift:total(rows,'shift'),
    activated:rows.filter(r=>r.fast||r.early||r.shift).length,
    credit:rows.every(r=>r.credit!=null)?avg(rows,'credit'):null,mining:avg(rows,'mining'),delivery:avg(rows,'delivery'),rcl2:avg(rows,'rcl2'),tail:avg(rows,'tail'),
    floor:Math.min(...end.map(v=>v.score)),injured:injured.length,after:injured.length?avg(injured,'after'):null,
    ...Object.fromEntries(Object.keys(end[0]).map(k=>[k,avg(end,k)]))}
}
function group(matches){
  const statsBy=arms.map(a=>stats(matches.map(m=>m.rows.find(r=>r.variant===a))))
  for(const s of statsBy){
    const same=matches.map(m=>m.rows.find(r=>r.variant===s.variant))
    const rivals=same[0].peers.map((_,i)=>same.map(r=>r.peers[i]))
    const high=k=>Math.max(...rivals.map(rows=>avg(rows,k)))
    s.peer=high('score')
    s.lead=100*(s.score/s.peer-1)
    s.pass=s.activated>0&&s.score>s.peer&&s.tail>=high('tail')&&s.floor>=statsBy[0].floor&&s.lost<=statsBy[0].lost
  }
  return statsBy
}
function report(){
  const matches=original.map((j,index)=>{
    const raw=arms.map(a=>readArm(index,a))
    for(const run of raw)assert.deepEqual(run.start,raw[0].start)
    const rows=raw.map(x=>x.summary)
    return {index,seed:j.seed,rotation:j.rotation,home:rows[0].home,rows}
  })
  const maps=[...new Set(matches.map(m=>m.seed))].map(seed=>({seed,table:group(matches.filter(m=>m.seed===seed))}))
  const table=group(matches)
  const pass=arms.filter((_,i)=>maps.every(m=>m.table[i].pass))
  return {matches,table,maps,pass}
}
if(require.main===module){
  const result=report()
  require('./pool.cjs').saveOnce('reach-results.json',result)
  console.log('Short screen',result.pass)
}
module.exports={times,arms,report,readArm,analyze,stats,sample,group,recovery}

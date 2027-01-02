'use strict'
const assert=require('node:assert/strict')
const {sample}=require('./reach-report.cjs')
const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
const {paired}=require('./greed-report.cjs')
function windowAt(d,m){
  // Fixed windows ending at the last sample strictly before spawn and
  // starting at the first sample at or after it. Exclude incomplete pairs.
  const end=Math.floor((m.tick-1)/50),start=Math.ceil(m.tick/50)
  if(end<11||start+10>=d.frames.length)return null
  const qty=k=>d.frames[k].scores[m.predicted].rooms[m.target]||0
  const before=qty(end)-qty(end-10),after=qty(start+10)-qty(start)
  assert(before>=0&&after>=0)
  return {before,after}
}
function ordersPaid(d){
  const actual=d.pursuit.orders.filter(o=>o.press),paid=actual.reduce((n,o)=>n+o.cost,0)
  const intended=d.pursuit.press.spent
  assert(actual.every(o=>o.cost===200))
  assert(Number.isSafeInteger(intended)&&intended>=paid&&intended%200===0)
  return {orders:actual.length,paid,intended,unconfirmed:(intended-paid)/200}
}
function missions(j,d,rival){
  const {sent,seen,closed,unknown,missions:all}=d.beacon
  const orders=d.pursuit.orders.filter(o=>o.press)
  assert.equal(orders.length,all.length)
  assert(seen+closed<=sent)
  const n=d.players.length,damage=Array(n).fill(0)
  const redirects=[]
  let judged=0,correct=0,hit=0,hitGuess=0,matched=0
  for(const [i,m] of all.entries()){
    const o=orders[i]
    assert.equal(o.tick,m.tick)
    assert.equal(o.cost,200)
    assert.equal(o.target,m.target)
    assert.equal(m.damage.length,n)
    assert.equal(m.damage[j.seat],0)
    assert(Number.isInteger(m.predicted)&&m.predicted>=-1&&m.predicted<n&&m.predicted!==j.seat)
    if(m.predicted>=0){
      judged++
      if(m.carrier)matched++
      if(m.predicted===rival)correct++
      if(m.damage[m.predicted]>0)hitGuess++
    }
    if(m.damage[rival]>0)hit++
    for(const [k,v] of m.damage.entries()){assert(Number.isSafeInteger(v)&&v>=0);damage[k]+=v}
    if(m.old!==m.target){
      assert(m.predicted>=0&&m.carrier)
      assert(d.rooms.includes(m.old)&&d.rooms.includes(m.target))
      const {tick,old,target,predicted,first}=m
      redirects.push({tick,old,target,first,predicted:d.players[predicted].version,
        hit:m.damage[predicted],top:m.damage[rival],total:m.damage.reduce((x,y)=>x+y,0),window:windowAt(d,m)})
    }
  }
  const tracked=damage.reduce((x,y)=>x+y,0)
  assert.equal(tracked+unknown,d.pursuit.damage)
  return {sent,seen,closed,unknown,tracked,damage,...ordersPaid(d),
    judged,correct,hit,matched,hitGuess,rivalDamage:damage[rival],redirects}
}
function summary(j,d,g){
  const rival=d.players.findIndex(p=>p.version===g.rival)
  assert(rival>=0&&rival!==j.seat)
  const f=d.frames.at(-1),s=j.seat,us=sample(d,s,20000),top=sample(d,rival,20000)
  assert.equal(top.score,g.rivalScore)
  assert.equal(us.score,g.final.score)
  const targets=d.players.map((p,i)=>{
    const a=f.account.combat[s][i]
    return {name:p.version,mined:f.scores[i].remoteHarvest,delivered:f.flow[i].delivered,
      damage:a.damage,lost:a.lostCost}
  })
  const result={rival,targets,military:us.military,armyDamage:targets[rival].damage,
    ...ordersPaid(d)}
  if(d.beacon)Object.assign(result,missions(j,d,rival))
  return result
}
function add(report,dir,run){
  const job=(v,index)=>require('./pursuit-'+v+'-lock.json').find(j=>j.index===index)
  for(const index of [1,4]){
    const a=job('Dry',index),d=read(file(a.id))
    const group=report.rows.find(row=>row[0].index===index)
    const base=group.find(g=>g.variant==='Dry'&&!g.title)
    base.pressure=summary(a,d,base)
    const again=group.find(g=>g.variant==='Dry'&&g.title)
    if(again){
      const replay=read(require('./replica.cjs').spec('check1','Dry',index).done)
      assert.equal(again.code,base.code)
      again.pressure=summary(a,replay,again)
    }
    for(const v of ['Beacon','Circuit']){
      const j=job(v,index),b=read(file(j.id))
      paired(a,j)
      for(const k of ['rooms','coords','controllers','terrain'])assert.deepEqual(d[k],b[k])
      assert.deepEqual(b.players.map(p=>p.spawn),d.players.map(p=>p.spawn))
      const g=run(j,dir,b)
      assert(b.beacon)
      g.pressure=summary(j,b,g)
      group.push(g)
    }
  }
  if(dir)assert.equal(new Set(report.rows.flat().map(g=>g.replay.file)).size,report.rows.flat().length)
}
module.exports={ordersPaid,summary,missions,windowAt,add}

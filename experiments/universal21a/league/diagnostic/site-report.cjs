'use strict'
// This experiment deliberately changes one spawn position. Keep the
// original fixture and the three unchanged opponents verifiable separately.
const assert=require('node:assert/strict')
const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
const {sample}=require('./reach-report.cjs')
const ticks=[500,1000,5000,10000,15000,20000]
function occupancy(frames,seat,home,mine,t){
  const series=frames.filter(f=>f.tick>1&&f.tick<=t)
  const staffed=series.filter(f=>f.creeps.some(([i,k,x,y,r])=>i===seat&&k===home&&r==='m'&&
    Math.max(Math.abs(x-mine[0]),Math.abs(y-mine[1]))===1))
  return {occupied:staffed.length,samples:series.length,first:staffed[0]?.tick??null}
}
function check(a,j,d,b){
  for(const k of ['index','seed','terrain','home','rotation','seat','ticks','roles'])
    assert.deepEqual(a[k],j[k])
  const s=j.seat
  for(const k of ['rooms','terrain','controllers','coords'])assert.deepEqual(d[k],b[k])
  for(const i of j.roles.slice(0,3)){
    assert.equal(a.hashes[i],j.hashes[i])
    for(const k of ['room','version','spawn','hash'])assert.deepEqual(d.players[i][k],b.players[i][k])
  }
  assert.equal(d.players[s].room,b.players[s].room)
  assert.deepEqual(d.players[s].spawn,j.site.original.pos)
  assert.deepEqual(b.players[s].spawn,j.site.best.pos)
  assert.notDeepEqual(d.players[s].spawn,b.players[s].spawn)
  if(j.variant==='Berth')assert.equal(a.hashes[s],j.hashes[s])
  else assert.notEqual(a.hashes[s],j.hashes[s])
  assert.equal(d.recorded,20000)
  assert.equal(b.recorded,d.recorded)
  assert.equal(b.engine,d.engine)
  assert.deepEqual(d.players.map(p=>p.hash),a.hashes)
  assert.deepEqual(b.players.map(p=>p.hash),j.hashes)
  const audit=b.berth
  assert.deepEqual(audit.placement,j.site)
  assert.deepEqual(audit.checkpoints.map(q=>q.tick),ticks)
  for(const key of ['shared','all','count']){
    assert.equal(audit[key],audit.checkpoints.at(-1)[key])
    audit.checkpoints.forEach((c,k)=>{
      assert(Number.isSafeInteger(c[key])&&c[key]>=(audit.checkpoints[k-1]?.[key]||0))
      assert(c.shared<=c.all)
    })
  }
}
function profile(j,d,position,far){
  const s=j.seat,p=d.players[s]
  const stages=ticks.map(t=>{
    const f=d.frames[t/50],cost=f.cost[s]
    const {score,local,net,spawn,delivered,military,upgrades,lost}=sample(d,s,t)
    const {emptyWork,workTicks,usedWork,homeCars,remoteCars,homeCarCount,remoteCarCount}=cost
    const orders=d.pursuit.orders.filter(o=>o.tick<=t)
    const sum=roles=>orders.reduce((n,o)=>n+(roles.includes(o.role)?o.cost:0),0)
    const miners=sum(['m']),remoteMiners=sum(['rm']),workers=sum(['w','u']),raiders=sum(['intercept'])
    const misc=spawn-miners-remoteMiners-homeCars-remoteCars-workers-raiders
    assert.equal(orders.reduce((n,o)=>n+o.cost,0),spawn)
    assert(misc>=0)
    assert.equal(sum(['rc']),remoteCars)
    assert.equal(sum(['c']),homeCars)
    assert.equal(orders.filter(o=>o.role==='rc').length,remoteCarCount)
    const q=d.berth?.checkpoints.find(a=>a.tick===t)
    const attendance=occupancy(d.frames,s,p.room,far,t)
    assert.equal(attendance.samples,t/50)
    const gap=score-Math.max(...d.players.map((_,i)=>i===s?-Infinity:sample(d,i,t).score))
    assert(Number.isFinite(gap))
    return {t,gap,score,local,net,spawn,delivered,military,upgrades,lost,emptyWork,workTicks,usedWork,
      homeCars,remoteCars,homeCarCount,remoteCarCount,miners,remoteMiners,workers,raiders,misc,
      shared:q?.shared??null,all:q?.all??null,transfers:q?.count??null,other:local+delivered-spawn-net,
      ...attendance}
  })
  return {spawn:p.spawn,controllerCost:position.upgrade,mines:position.mines,far,
    first:d.berth?.first??null,stages}
}
function add(report,dir,run){
  const job=(v,i)=>require('./pursuit-'+v+'-lock.json').find(a=>a.index===i)
  for(const index of [3,4]){
    const a=job('Dry',index),d=read(file(a.id)),site=job('Berth',index).site
    const list=report.rows.find(group=>group[0].index===index)
    const ref=list.find(g=>g.variant==='Dry'&&!g.title)
    const [x,y]=site.best.pos
    const far=d.coords[d.players[a.seat].room].filter(([u,v])=>Math.max(Math.abs(u-x),Math.abs(v-y))>2)
    assert.equal(far.length,1)
    ref.site=profile(a,d,site.original,far[0])
    function verify(g){
      const z=g.site.stages.at(-1)
      for(const k of ['score','net','delivered'])assert.equal(z[k],g.final[k])
      assert.equal(z.upgrades,g.final.up)
      assert.equal(z.spawn,g.spawn)
      assert.equal(z.gap,z.score-g.rivalScore)
    }
    verify(ref)
    for(const v of ['Berth','Tap']){
      const j=job(v,index),b=read(file(j.id))
      assert.deepEqual(site,j.site)
      check(a,j,d,b)
      const g=run(j,dir,b)
      g.site=profile(j,b,j.site.best,far[0])
      verify(g)
      list.push(g)
    }
  }
  if(dir)assert.equal(new Set(report.rows.flat().map(g=>g.replay.file)).size,report.rows.flat().length)
}
// Compare executed spawns, not requests. Earlier differences can be caused by
// ordinary replay noise or the adaptive goal outside of the queue.
function firstChange(left,right){
  for(let i=0;i<Math.max(left.length,right.length);i++){
    // Room-object IDs are generated independently by each engine run.
    const intent=o=>o&&{tick:o.tick,role:o.role,cost:o.cost,target:o.target??null}
    const a=intent(left[i]),b=intent(right[i])
    if(!require('node:util').isDeepStrictEqual(a,b))
      return {tap:a||null,carry:b||null,tick:Math.min(a?.tick??Infinity,b?.tick??Infinity)}
  }
  return null
}
function evidence(game,base){
  const flow=game.directFlow
  assert.equal(game.complete,true)
  assert(flow&&Number.isInteger(flow.tick)&&flow.samples>0)
  const lines=Object.values(flow.lines)
  assert(lines.length)
  const sum=k=>lines.reduce((n,l)=>n+(l[k]??0),0)
  for(const l of lines){
    assert(l.credited>=0&&l.reduced>=0&&l.reduced<=flow.samples)
    if(l.queueTicks)assert(l.firstQueue<=flow.tick&&l.original>l.adjusted&&l.adjusted>=6)
  }
  const changes=onlyCars=>firstChange(...[base,game].map(d=>d.pursuit.orders.filter(o=>!onlyCars||o.role==='c')))
  return {samples:flow.samples,tick:flow.tick,shared:game.berth.shared,credited:sum('credited'),
    reduced:sum('reduced'),queue:sum('queueTicks'),firstQueue:lines.map(l=>l.firstQueue).filter(Number.isInteger).sort((a,b)=>a-b)[0]??null,
    change:changes(false),car:changes(true)}
}
function addCarry(report,dir,run){
  for(const j of require('./pursuit-NetCarry-lock.json')){
    const job=v=>require('./pursuit-'+v+'-lock.json').find(x=>x.index===j.index)
    const a=job('Dry'),t=job('Tap'),g=read(file(j.id)),tap=read(file(t.id))
    const list=report.rows.find(group=>group[0].index===j.index)
    assert.deepEqual(t.site,j.site)
    assert.deepEqual(tap.players.map(p=>p.spawn),g.players.map(p=>p.spawn))
    assert.notEqual(t.hashes[t.seat],j.hashes[j.seat])
    check(a,j,read(file(a.id)),g)
    const game=run(j,dir,g)
    game.site=profile(j,g,j.site.best,list.find(x=>x.variant==='Tap').site.far)
    game.carry=evidence(g,tap)
    game.carry.repeat=require('./carry-repeat.cjs').compare(j,g)
    const end=game.site.stages.at(-1)
    assert.equal(end.score,game.final.score)
    assert.equal(end.gap,end.score-game.rivalScore)
    assert.equal(end.shared,game.carry.shared)
    list.push(game)
  }
}
module.exports={add,check,occupancy,profile,addCarry,evidence,firstChange}

'use strict'
const assert=require('node:assert/strict')
const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
const {paired}=require('./greed-report.cjs'),{spec,drift}=require('./replica.cjs')
function distance(a,b){
  const [x,y]=a.match(/\d+/g).map(Number),[u,v]=b.match(/\d+/g).map(Number)
  return Math.abs(x-u)+Math.abs(y-v)
}
function inspect(job,d){
  const h=job.home,s=job.seat,end=d.frames.at(-1).scores[s]
  const {scoutTicks,outside,deep,arrivals,sight}=d.visits
  const names=Object.keys(sight).filter(n=>distance(n,h)===2)
  assert(scoutTicks>=outside&&outside>=deep&&deep>=arrivals.length)
  for(const e of arrivals){
    assert(e.tick>=e.at&&e.tick<=job.ticks)
    assert.equal(distance(e.room,h),2)
  }
  // The AI's estimate of receipts is not the engine's delivery ledger.
  // Some rooms were already seen by another unit before a scout arrived.
  const rooms=[...new Set([...names,...arrivals.map(e=>e.room),
    ...Object.keys(end.rooms).filter(n=>distance(n,h)===2)])].sort().map(room=>{
    const visits=arrivals.filter(e=>e.room===room)
    const first=visits[0]?.tick??null
    return {room,first,visits:visits.length,seen:sight[room]?.first??null,
      mined:end.rooms[room]||0,credited:sight[room]?.back??null,paid:sight[room]?.paid??null}
  })
  return {scoutTicks,outside,deep,arrivals:arrivals.length,first:arrivals[0]?.tick??null,rooms}
}
function intervals(job,d){
  const {sample}=require('./reach-report.cjs'),s=job.seat
  const list=[]
  let before={}
  for(let t=2000;t<=job.ticks;t+=2000){
    const p=sample(d,s,t)
    p.pause=d.frames[t/50].switchI.league[s].anchor.pause
    const row={tick:t}
    for(const k of ['mined','delivered','military','lost','upgrades','net','pause']){
      row[k]=p[k]-(before[k]||0)
      assert(Number.isFinite(row[k]))
    }
    list.push(row)
    before=p
  }
  return list
}
function add(report,dir,run){
  const priorities=require('./beacon-results.json')
  report.priorities=Object.values(priorities).map(list=>{
    const group={games:list.length,orders:list.reduce((n,g)=>n+g.orders,0)}
    group.views=list[0].results.map(({mode},i)=>{
      const sum=k=>list.reduce((s,r)=>s+r.results[i][k],0)
      return {mode,classified:sum('classified'),correct:sum('correct'),net:sum('net')}
    })
    return group
  })
  const find=(v,i)=>require('./pursuit-'+v+'-lock.json').find(j=>j.index===i)
  for(const group of report.rows){
    const i=group[0].index
    for(const v of i===1?['Dry','DryWindow']:[3,4].includes(i)?['Itinerary']:[]){
      const repeat=v!=='Itinerary',label=repeat?'check1':'',j=find(v,i),base=repeat?j:find('Dry',i)
      if(!repeat)paired(base,j)
      const a=read(file(base.id)),b=read(repeat?spec(label,v,i).done:file(j.id))
      const ref=group.find(g=>g.variant===base.variant)
      assert.equal(ref.code,base.hashes[base.seat])
      assert.deepEqual(a.players.map(p=>p.spawn),b.players.map(p=>p.spawn))
      const g=run(j,dir,b,label)
      const q=drift(a,b,j.seat)
      g.diverged={order:q.order?.tick??null,sample:q.sample?.tick??null}
      ref.intervals=intervals(base,a)
      g.intervals=intervals(j,b)
      g.title=repeat?v+' 重跑':v
      g.reference=ref.variant
      if(!repeat){
        g.scouting=inspect(j,b)
        for(const q of g.scouting.rooms)q.owned=b.players.some(p=>b.rooms[p.room]===q.room)
        g.scouting.before=outer(a,j)
        g.scouting.after=outer(b,j)
      }
      group.push(g)
    }
  }
  const games=report.rows.flat()
  if(dir)assert.equal(new Set(games.map(g=>g.replay.file)).size,games.length)
}
function outer(d,j){
  return Object.entries(d.frames.at(-1).scores[j.seat].rooms)
    .reduce((n,[name,amount])=>n+(distance(name,j.home)===2?amount:0),0)
}
module.exports={add,inspect,outer,intervals}

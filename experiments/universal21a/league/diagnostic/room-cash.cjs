'use strict'
const assert=require('node:assert/strict')
const sum=x=>Object.values(x).reduce((a,b)=>a+b,0)
// Only own creeps inside their own room enter inventory. Enemy cargo is not
// ours. Ground piles and tombstones are public stock and counted separately.
function tracker(rooms,players,owner){
  const homes=players.map(p=>rooms[p.room])
  let past=new Map(),last=-1
  const stats=homes.map((home,i)=>({home,i,inbound:0,outbound:0,haulers:0,cost:0,parts:0,small:0,
    batched:0,extraCost:0}))
  return function record(t,all,mem){
    assert.equal(t,++last)
    const next=new Map(),stock=homes.map(()=>({floor:0,dead:0,pool:0,carried:0,other:0}))
    for(const o of all){
      const i=homes.indexOf(o.room),side=owner(o),energy=o.store?.energy||0
      if(i>=0){
        const x=stock[i]
        if(o.type==='energy')x.floor+=o.energy
        else if(o.type==='tombstone'||o.type==='ruin')x.dead+=energy
        else if(o.type==='container')x.other+=energy
        else if(side===i)x[o.type==='creep'?'carried':'pool']+=energy
      }
      if(o.type!=='creep'||side<0)continue
      const here=side===i,p=past.get(o._id),s=stats[side]
      if(p&&p.here!==here)s[here?'inbound':'outbound']+=energy
      if(!p&&t&&o.spawning&&mem[side].creeps[o.name]?.role==='c'){
        const n=o.body.filter(b=>b.type==='carry').length
        assert(o.body.every(b=>['move','carry'].includes(b.type)))
        s.cost+=50*o.body.length
        s.parts+=n
        s.haulers++
        if(n<=2)s.small++
        const b=mem[side].bulkBid
        if(b&&b.last===mem[side].v13e?.lastSpawn&&b?.pairs===n&&o.name.endsWith('-'+b.last)){
          s.batched++
          s.extraCost+=100*(n-b.normal)
        }
      }
      next.set(o._id,{here})
    }
    past=next
    for(const [i,s] of stats.entries()){
      if(!t)s.start=stock[i]
      s.end=stock[i]
    }
    return stats
  }
}
function balance(raw){
  const {frames,stock,trace,horizon,seat,skim,bulk,extra}=raw
  const last=frames.at(-1).stats
  return stock.map((s,i)=>{
    const measures=trace.find(r=>r.name===s.home)
    assert.equal(measures.ticks,horizon)
    const {loss,picks,regen,actions}=measures
    const {local,delivered,spawn,other,upgrades,net,army,lost}=last[i]
    assert.equal(net,local+delivered-spawn-other)
    const crossing=s.inbound-s.outbound
    const correction=crossing-delivered
    const change=sum(s.end)-sum(s.start)
    const delta=sum(loss)
    const residual=net+correction+regen-upgrades-change-delta
    const row={...s,version:raw.versions[i],local,delivered,spawn,other,upgrades,net,army,lost,
      loss,picks,regen,crossing,correction,change,decay:delta,residual,actions:actions.length}
    if(i===seat){
      row.skim=skim
      row.bulk=bulk
      row.extra=extra
      assert.equal(row.cost,raw.orders.filter(o=>o.role==='c').reduce((n,o)=>n+o.price,0))
    }
    assert(Number.isFinite(residual))
    return row
  })
}
module.exports={tracker,balance}

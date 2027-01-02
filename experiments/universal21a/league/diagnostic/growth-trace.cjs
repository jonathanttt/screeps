'use strict'
// Probe executes Greed with additional counters only. It never sends intents.
const assert=require('node:assert/strict')
function trace({now,cap,info,src,d,receipt,funds,ready,policy,reach,power,hold,local,contested,expand,price,minerDue,available}){
  const counters=Memory.growthTrace||={all:{},intervals:{}}
  const part=counters.intervals[Math.floor((now-1)/2000)]||={}
  const hit=k=>{
    for(const a of [counters.all,part])a[k]=(a[k]||0)+1
  }
  hit('visible')
  if(!minerDue)return
  hit('missing')
  if(!(receipt?.total>=1500))return hit('new')
  hit('established')
  const blocks={capacity:cap<650,funds:funds<850,controller:!info.ctrl,cycle:d.cycle>135,
    stale:now-receipt.last>Math.max(360,d.cycle*3),notReady:!ready,policy:policy!=='open',
    unreachable:!reach,foreign:!!info.foreign,cooldown:!!info.until||info.brake>now,
    enemies:!!power,hold:!!hold,local:!local,contested:!!contested,expensive:!price}
  let n=0,only
  for(const [k,v] of Object.entries(blocks))if(v){
    if(!n)hit('first_'+k)
    hit('fail_'+k);n++;only=k
  }
  if(n===1)hit('only_'+only)
  if(!n)hit('eligible')
  if(expand){
    hit('expand')
    if(available>=650)hit('liquid')
  }
}
function patch(m){
  m.growthTrace='module.exports='+trace.toString()
  for(const k of ['u18remote','he_u18remote']){
    const edit=(a,b)=>{
      assert.equal(m[k].split(a).length,2,a)
      m[k]=m[k].replace(a,()=>b)
    }
    edit('   const order=team.some(c=>c.memory.line===src.id)',`   require('growthTrace')({now,cap,info,src,d,receipt:state.harbor?.[src.id],funds,ready,policy,reach,power,
    hold:j.floor||j.coverBid||j.hold,local:healthy('c')>=2&&healthy('u')&&j.work>=8,
    contested:d.contested,expand,available:sp.room.energyAvailable,
    price:growth.scale({src,receipt:{total:2000,last:now},info:{ctrl:{cost:info.ctrl?.cost||0}},
      cycle:Math.min(d.cycle,135),now,cap:Math.max(cap,650),safe:true,credits:900}),
    minerDue:!miners&&rate>0&&!pending.length&&now-(info.minerAt?.[src.id]??-500)>150})
   const order=team.some(c=>c.memory.line===src.id)`)
    edit(' if(offer?.reason===\'advance\'){',` if(Memory.growthTrace){
  const p=Memory.growthTrace.all
  for(const o of bids)if(o.growth)p['bid_'+o.growth]=(p['bid_'+o.growth]||0)+1
  if(offer?.growth)p['top_'+offer.growth]=(p['top_'+offer.growth]||0)+1
 }
 if(offer?.reason==='advance'){`)
    edit(' if(next.growth)memory.growth=next.growth',` if(next.growth){
   const p=Memory.growthTrace.all
   p['attempt_'+next.growth]=(p['attempt_'+next.growth]||0)+1
   memory.growth=next.growth
 }`)
    new Function('module','require',m[k])
  }
  return m
}
module.exports={trace,patch}

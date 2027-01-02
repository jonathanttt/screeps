'use strict'
// Use the exact C6 multi-retirement loop but leave the Shift workforce floor,
// walk estimate, price, body, seat checks and funding window unchanged.
const assert=require('node:assert/strict')
function patch(base){
 const src=require('../../v22/pressure/lab/base.cjs').compile().modules.u16scale
 const start=src.indexOf('  const work = workers.reduce('),end=src.indexOf('  const due = dueIn <= 0',start)
 assert(start>0&&end>start)
 const loop=src.slice(start,end)
 assert(loop.includes('(needed - 1) * spacing'))
 const fn=`function advance(cap,distance,crew){
  const current=quote(cap,distance,crew)
  if(current||cap<500||!Number.isFinite(distance))return current
  const workers=crew.filter(c=>c.memory.role==='u'||c.memory.role==='w')
  const live=workers.filter(c=>!c.spawning).sort((a,b)=>a.ticksToLive-b.ticksToLive)
  const lead=Math.min(190,Math.ceil(distance*1.4)+72)
  const maxSeats=Memory.shift?.seats||0
  if(workers.length>=maxSeats||live.length<2)return
  // Only advance an order that Shift would have made at the next shortage.
  let bid
  for(const c of live){
    if(c.ticksToLive<=lead)continue
    bid=quote(cap,distance,crew,c.ticksToLive)
    if(bid)break
  }
  if(!bid)return
  const parts=(c,type)=>c.body.filter(p=>p.type===type&&p.hits!==0).length
  const target=12,workPerBody=bid.w
  const spacing=Math.max(3*(2*bid.w+bid.carry),Math.ceil(bid.price/target))
${loop}
  if(!growing&&dueIn<=0)return {...bid,advance:true,dueIn,spacing,lead}
}
`
 let shift=base.shift
 for(const [key,to] of [
   ['function quote(cap,distance,crew)','function quote(cap,distance,crew,window)'],
   ['const lead=Math.min','const lead=window??Math.min'],
   ['function plan(',fn+'function plan('],
   ['const offer=quote(','const offer=advance('],
   ['module.exports={quote,','module.exports={advance,quote,']
 ]){
   assert.equal(shift.split(key).length,2)
   shift=shift.replace(key,()=>to)
 }
 new Function('module','require',shift)
 return {...base,shift}
}
module.exports={patch}

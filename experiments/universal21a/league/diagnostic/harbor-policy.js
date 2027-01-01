'use strict'
// Intercept only the room-wide route alarm. All other stops and the original
// funding, production and survival checks still apply to the candidate.
function credit(book,id,n,t,tag) {
  if(!id||!(n>0))return
  const row=book[id]||(book[id]={total:0,tagged:0})
  row.total+=n
  if(tag)row.tagged+=n
  row.last=t
  const b=Math.floor(t/300)
  if(b!==row.slot){
    row.prior=row.slot===b-1?row.flow:0
    row.slot=b
    row.flow=0
  }
  row.flow+=n
}
function opening({policy,reason,now,info,rooms,contested,receipts}) {
  if(policy==='open')return 'open'
  if(policy!=='hold'||reason!=='route')return 'policy'
  if(contested||!info.path||info.path.length<2||
    info.path.slice(1).some(k=>rooms[k]?.seen!==now||rooms[k].blocked||rooms[k].issue||rooms[k].threat||rooms[k].foreign))return 'unsafe'
  if(!receipts||now-receipts.last>300)return 'cold'
  // A complete previous bucket plus the current partial bucket, at most 599 ticks.
  const income=receipts.flow+(receipts.slot===Math.floor(now/300)?receipts.prior:0)
  return income>=300?'route':'cold'
}
function inspect({d,cap,crew,plan,policy,reason,now,info,rooms,receipts,local,reach,ready,rate,risk,proven,miners,hold,avoid}) {
  const cars=crew.filter(c=>c.memory.role==='rc'&&!c.memory.withdrawn)
  const spawn=6*Math.min(7,Math.floor(cap/100)),lead=Math.ceil(d.cycle/2)+spawn+12
  const expiry=cars.filter(c=>c.ticksToLive<=lead+spawn)
  if(!expiry.length||expiry.length===1&&expiry[0].ticksToLive>lead)return null
  const result={line:d.id,room:info.path.at(-1),cars:cars.length,expiry:expiry.length,
    ttl:Math.min(...expiry.map(c=>c.ticksToLive)),capacity:d.capacity,goal:d.goal,
    stock:d.ground,work:d.work,cycle:d.cycle,gain:plan?.gain||0,reason}
  result.stage=info.until||!reach||avoid||d.cycle>250||cap<300?'reach':
    !miners||!rate||d.work<2?'mine':risk?'risk':
    !proven||info.back<1500||info.back<=info.paid||info.brake>now?'profit':
    !local||!ready||hold||cap<650?'home':!plan?'price':
    opening({policy,reason,now,info,rooms,contested:d.contested,receipts})
  return result
}
module.exports={credit,opening,inspect}

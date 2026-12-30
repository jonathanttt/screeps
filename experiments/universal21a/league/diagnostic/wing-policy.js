'use strict'
// One temporary assignment, paid for with time from an existing fighter.
// Measure only receipts that the bot already confirmed at its own home.
function sample(s,rooms,now){
  if(s.at!=null&&now-s.at<25)return
  s.at=now
  const totals={}
  for(const [name,r] of Object.entries(rooms))if(r.back>0)totals[name]=r.back
  s.history.push({at:now,totals})
  while(s.history.length>1&&s.history[1].at<=now-600)s.history.shift()
  const prev=s.history[0]
  if(now-prev.at<600)return
  const delta={}
  let primary
  for(const name of Object.keys(totals)){
    delta[name]=totals[name]-(prev.totals[name]||0)
    if(!primary||delta[name]>delta[primary])primary=name
  }
  s.delta=delta
  s.primary=primary
}
function available(r,b,now){
  return r?.source&&!r.blocked&&!r.issue&&!r.foreign&&!(r.until>now)&&!(r.brake>now)&&
    b&&!b.closed&&now-b.seen<=100
}
function dispatch(s,rooms,book,neighbors,visible,force,pivot,homeDanger,now){
  sample(s,rooms,now)
  const a=s.audit
  const stop=reason=>{
    if(!s.job)return
    const j=s.job
    a[reason]=(a[reason]||0)+1
    s.last={dest:j.dest,at:now,reason}
    s.rest[j.dest]=now+(reason==='timeout'?350:125)
    delete s.job
  }
  if(pivot||homeDanger){stop('recall');return}
  if(!s.job&&(now%10||!s.primary||s.delta[s.primary]<2400))return
  const power=c=>c.getActiveBodyparts('ranged_attack')
  const ready=force.filter(c=>!c.spawning&&c.getActiveBodyparts('move')&&power(c))
  if(ready.length<3){stop('recall');return}
  const pressure=n=>now-book[n]?.risk<=45?book[n].enemy:0
  const protect=n=>n&&pressure(n)>0&&visible[n]?.clients.length>0
  if(s.job){
    const j=s.job,n=j.dest,r=rooms[n],b=book[n],c=ready.find(c=>c.name===j.unit)
    if(!c||c.ticksToLive<100||c.hits<.7*c.hitsMax||pressure(n)>power(c)+1){
      stop('danger');return
    }
    if(!available(r,b,now)||c.memory.target!==n&&protect(c.memory.target)||
       c.room.name!==n&&protect(c.room.name)){stop('recall');return}
    if(now-j.start>330){stop('timeout');return}
    if(c.room.name===n&&!j.arrival){
      j.arrival=now;j.balance=r.back
      a.arrived++
    }
    // Never credit cargo delivered before our arrival. Attribution is
    // observational: even later cargo might have been en route already.
    if(j.arrival&&now>j.arrival&&r.back>j.balance&&!j.receipt){
      j.receipt=now
      a.returned++
      a.wait+=now-j.arrival
    }
    if(j.receipt&&now-b.risk>55){stop('clear');return}
    return {unit:c,dest:n}
  }
  let choice,best=-1
  for(const n of neighbors){
    const r=rooms[n],b=book[n]
    if(n===s.primary||s.rest[n]>now||!available(r,b,now)||!r.last||r.back<600||
      now-r.last>900||now-r.last<100||now-b.risk>90||!b.enemy||
      !visible[n]?.clients.length)continue
    const sent=ready.filter(c=>c.memory.target===n||c.room.name===n)
    if(sent.length>=2||sent.reduce((sum,c)=>sum+power(c),0)>b.enemy)continue
    const value=Math.min(1800,s.delta[n]||0)+Math.min(1200,r.back/6)-2*r.source.cost
    for(const c of ready){
      if(sent.includes(c)||c.hits<c.hitsMax*.9||c.ticksToLive<330||!c.getActiveBodyparts('heal')||
        c.memory.mend||power(c)<b.enemy||protect(c.memory.target)||protect(c.room.name)||
        c.memory.target===s.primary||c.room.name===s.primary)continue
      const score=value+100*power(c)+c.ticksToLive/20
      if(score>best){best=score;choice={unit:c,dest:n}}
    }
  }
  if(!choice)return
  a.sent++
  s.job={unit:choice.unit.name,dest:choice.dest,start:now}
  return choice
}
function field(force,pivot,visible,book,neighbors,now){
  const s=Memory.wing ||= {rest:{},history:[],audit:{sent:0,arrived:0,returned:0,wait:0}}
  return dispatch(s,Memory.v13e?.outposts?.rooms||{},book,neighbors,visible,force,pivot,
    Memory.v13eStatus?.wartime?.blockRemote,now)
}
module.exports={field,dispatch,sample}

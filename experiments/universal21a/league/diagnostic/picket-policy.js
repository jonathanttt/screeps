'use strict'
// A single, temporary detachment. Do not change the budget, recruit extra
// fighters or replace the guard's regular assignment in creep memory.
function mark(record,now,values){
  // Require an actual spotter and an economically valuable contact.
  let best=0
  for(const [c,value] of values){
    if(c.getActiveBodyparts(WORK)&&value>=555||c.getActiveBodyparts(CLAIM)||
      c.getActiveBodyparts(CARRY)&&(c.store.energy||0)>=100)best=Math.max(best,value)
  }
  if(!best)return
  const p=record.workLog ||= {at:-1000,n:0,point:0}
  if(now-p.at>480)p.n=0
  if(!p.n||now-p.point>=25){p.n=Math.min(10,p.n+1);p.point=now}
  p.at=now
  p.top=best
}
function target(book,active,visible,now,rest){
  let choice,best=0
  for(const [name,b] of Object.entries(book)){
    const p=b.workLog
    if(b.closed||active.has(name)||!p||p.n<2||now-p.at>200||rest[name]>now||
       visible[name]?.clients.length||now-b.risk<75&&b.enemy>1)continue
    const points=Math.min(1200,p.top)+90*p.n-(now-p.at)*4-(now-b.risk<75?300:0)
    if(points>best){choice=name;best=points}
  }
  return choice
}
function abled(c){
  return !c.spawning&&c.getActiveBodyparts(RANGED_ATTACK)>0&&c.getActiveBodyparts(MOVE)>0
}
function field(force,book,active,visible,pivot,now){
  const s=Memory.picket ||= {rest:{},audit:{}}
  const a=s.audit
  const finish=why=>{
    if(!s.job)return
    const {dest}=s.job
    s.rest[dest]=now+(why==='empty'?300:120)
    a[why]=(a[why]||0)+1
    s.last={at:now,dest,why}
    delete s.job
  }
  if(now<850)return
  const available=force.filter(abled)
  if(pivot||available.length<3||Memory.v13eStatus?.wartime?.blockRemote){
    finish('defense')
    return
  }
  const near=name=>visible[name]?.clients.length&&now-book[name]?.risk<=35
  if(s.job){
    const {dest,unit,start}=s.job
    const b=book[dest],c=available.find(c=>c.name===unit)
    const rival=now-b?.risk<40?b?.enemy||0:0
    if(!c||c.ticksToLive<80||c.hits<c.hitsMax*.68||rival>c.getActiveBodyparts(RANGED_ATTACK)){
      finish('danger');return
    }
    if(!b||b.closed||active.has(dest)||visible[dest]?.clients.length||near(c.memory.target)){
      finish('defense');return
    }
    if(c.room.name===dest){
      if(!s.job.arrived){s.job.arrived=now;a.arrivals=(a.arrivals||0)+1}
      a.present=(a.present||0)+1
      if(now-Math.max(s.job.arrived,b.workLog?.at||0)>100){finish('empty');return}
    }
    if(now-start>(s.job.arrived?460:190)){finish('timeout');return}
    return {unit:c,dest}
  }
  if(now%10!==0)return
  const dest=target(book,active,visible,now,s.rest)
  if(!dest||available.some(c=>c.memory.target===dest||c.room.name===dest))return
  const free=available.filter(c=>c.ticksToLive>=380&&c.hits>=c.hitsMax*.9&&
    c.getActiveBodyparts(HEAL)>0&&!c.memory.mend&&!near(c.room.name)&&!near(c.memory.target)&&
    now-(book[c.memory.target]?.workLog?.at??-1000)>60)
  const strength=c=>1000*c.getActiveBodyparts(RANGED_ATTACK)+c.ticksToLive
  const c=free.sort((x,y)=>strength(y)-strength(x))[0]
  if(!c)return
  a.sent=(a.sent||0)+1
  s.job={dest,start:now,unit:c.name}
  return {unit:c,dest}
}
function shot(c,target,values){
  const a=Memory.picket.audit
  a.fire=(a.fire||0)+1
  if(values.get(target)>0)a.economic=(a.economic||0)+1
}
module.exports={mark,field,shot,target}

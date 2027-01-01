'use strict'
// One local alarm, one short patrol. The front is chosen independently of
// whether the injured creep is still counted as an employee.
function alarm(state,m,now){
  if(!m.target||!m.line)return
  state.hit[m.target]=now
  state.alarms++
}
function choose(s,now,areas){
  let winner
  for(const a of areas){
    if(a.closed||a.age>100||a.threat<=0||a.threat>Math.max(3,2*a.strength+1))continue
    // A live vehicle carrying cargo or an active mine with paying traffic
    // can claim a patrol. Empty sites may not consume it merely on history.
    if(!a.cargo&&!(a.work&&(a.cars||a.receipts)))continue
    const score=4*a.cargo+Math.min(1200,a.receipts)+Math.min(600,a.work*150)
      +Math.min(250,a.cars*100)+(a.urgent?750:0)-a.threat*80
      +(a.name===s.target&&now<s.until?400:0)
    if(score>0&&(!winner||winner.score<score))winner={name:a.name,score}
  }
  return winner?.name
}
function plan(s,now,old,book,visible,own,post,force,recall){
  if(!s||recall)return old
  for(const name in s.hit)if(now-s.hit[name]>300)delete s.hit[name]
  if(!Object.keys(s.hit).length)return old
  const strength=force.reduce((n,c)=>n+c.getActiveBodyparts(RANGED_ATTACK),0)
  const rows=[]
  for(const [name,b] of Object.entries(book)){
    const site=post.rooms?.[name]
    if(!site||b.closed||site.foreign||site.blocked||site.brake>now||now-b.risk>100)continue
    const units=own.filter(c=>!c.spawning&&c.memory.remote&&c.memory.target===name)
    const ids=new Set(units.map(c=>c.memory.line))
    let work=0,cars=0,cargo=0,receipts=0
    for(const id of ids){
      const r=post.harbor?.[id]
      if(r&&now-r.last<=300)receipts+=r.flow+(r.slot===Math.floor(now/300)?r.prior:0)
    }
    for(const c of units){
      if(c.memory.role==='rm'&&c.room.name===name)work+=c.getActiveBodyparts(WORK)
      if(c.memory.role==='rc'){
        cars++
        if(c.room.name===name)cargo+=c.store?.energy||0
      }
    }
    const v=visible[name]
    const urgent=v?.clients.some(c=>v.enemies.some(x=>
      (x.getActiveBodyparts(ATTACK)||x.getActiveBodyparts(RANGED_ATTACK))&&c.pos.getRangeTo(x)<=5))
    rows.push({name,work,cars,cargo,receipts,threat:b.enemy,age:now-b.risk,strength,urgent})
  }
  const dest=choose(s,now,rows)
  if(dest){
    if(s.target!==dest){s.changes++;s.until=now+80}
    s.target=dest
    s.covered++
    if(dest!==old)s.redirect++
    s.last={at:now,from:old||null,to:dest}
    return dest
  }
  // Keep unrelated offensive orders intact. Stop a forced rally at a
  // recently vacated front, without cancelling an independent raid.
  if(old&&s.hit[old]!=null&&!visible[old]?.clients.length){
    s.release++
    return null
  }
  return old
}
module.exports={choose,alarm,plan}

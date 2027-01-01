'use strict'
// A single reservation locks both sources. Price the contested portion only
// when a worker has actually reached a source. Do not book denial as income.
function quote(rows,steps){
  let lift=0,blocked=0,flow=0,line,high=0
  for(const d of rows){
    if(d.cycle<=0||d.cycle>220||!d.miners||d.capacity<150)continue
    const rate=Math.min(10,d.work*2,d.capacity/d.cycle)
    const rival=Math.min(5,2*d.rival)
    const base=rival?Math.min(5,rate,5*rate/(rate+rival)):Math.min(5,rate)
    const window=Math.max(0,600-steps-30-d.cycle)
    // Don't extrapolate a newly arrived competitor over a whole lifetime.
    const extra=(rate-base)*window*.7
    lift+=extra
    blocked+=Math.min(5-base,rival)*Math.min(window,200)*.5
    flow+=rate
    if(extra>high){high=extra;line=d.id}
  }
  const gain=Math.floor(lift+blocked-650)
  if(!line||flow<4||lift<450||gain<75)return
  return {gain,line,lift:Math.floor(lift),blocked:Math.floor(blocked)}
}
function book(ctx){
  const {name,room,info,team,now,all,guard,power,bids}=ctx
  if(!room||!info.ctrl||info.ctrl.cost>120||info.foreign||info.reserved||info.until||info.brake>now||
    power>guard||info.back<3000||info.back<info.paid||!(now-info.last<=300)||
    team.some(c=>c.memory.role==='rv'&&(c.spawning||c.ticksToLive>info.ctrl.cost)))return
  const s=Memory.control
  if(s.rest?.[name]>now)return
  const enemies=room.find(FIND_HOSTILE_CREEPS)
  const q=quote(all.filter(l=>!l.avoid).map(l=>({...l.d,rival:enemies.reduce((n,c)=>
    n+(c.pos.inRangeTo(l.source.x,l.source.y,1)?c.getActiveBodyparts(WORK):0),0)})),info.ctrl.cost)
  if(!q)return
  const line=all.find(l=>l.source.id===q.line)
  s.bids++
  bids.push({body:[CLAIM,MOVE],role:'rv',room:name,reason:'control',line:q.line,charge:650,
    debit:650,d:line.d,gain:q.gain,rank:700+Math.min(250,q.gain/3)})
}
function guard(force,visible,rooms,pivot,now,power){
  const s=Memory.control
  if(pivot||Memory.v13eStatus?.wartime?.blockRemote)return
  const fighters=force.filter(c=>!c.spawning&&c.getActiveBodyparts(MOVE)&&c.getActiveBodyparts(RANGED_ATTACK))
  if(fighters.length<2)return
  const lock=s.lock
  if(lock&&now<lock.until){
    const c=fighters.find(c=>c.name===lock.id)
    if(c&&c.hits>=c.hitsMax*.65&&c.memory.target===lock.room&&visible[lock.room]){
      c.memory.lock=now+5
      return c
    }
    delete s.lock
  }
  if(now%10)return
  let best,score=0
  for(const [name,v] of Object.entries(visible)){
    const r=rooms[name]
    if(!r||r.foreign||r.blocked||r.until||r.brake>now||!r.source||r.back<2000||
      r.back<r.paid||!(now-r.last<350)||!v.clients.some(c=>c.memory.role==='rm'))continue
    const miners=v.enemies.filter(e=>e.getActiveBodyparts(WORK)&&[r.source,r.spare].some(p=>p&&e.pos.inRangeTo(p.x,p.y,1)))
    if(!miners.length&&!v.enemies.some(e=>e.getActiveBodyparts(CLAIM)))continue
    const defending=force.filter(c=>c.memory.target===name&&c.ticksToLive>80)
    const margin=defending.reduce((q,c)=>q+power(c),0)-v.enemies.reduce((q,c)=>q+power(c),0)
    if(margin>=2||defending.length>=2)continue
    for(const c of fighters){
      if(c.memory.target===name||c.memory.mend||c.hits<c.hitsMax*.9||c.ticksToLive<230||
          c.memory.lock>now||power(c)+margin<1)continue
      // An escort may not leave a convoy with armed contact.
      const exposed=v=>v?.clients.length&&v.enemies.some(e=>power(e))
      if(exposed(visible[c.room.name])||exposed(visible[c.memory.target]))continue
      const value=miners.length*200+power(c)*70+Math.min(350,(r.back-r.paid)/50)+
        (c.room.name===name?250:0)-(visible[c.memory.target]?.clients.length?150:0)
      if(value>score){best={name,c};score=value}
    }
  }
  if(!best)return
  const {name,c}=best
  s.moves++
  s.lock={room:name,id:c.name,until:now+140}
  c.memory.target=name;c.memory.lock=now+5
  return c
}
module.exports={book,guard,quote}

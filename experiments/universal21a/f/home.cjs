'use strict'
const assert=require('node:assert/strict')

// A pioneer temporarily holds a vacant mining seat until the dedicated
// replacement arrives. Keep the real role and roster slot for cost accounting.
function reassign(sp,fields,seats,miners,workers,local,war){
  const status=Memory.v13eStatus.flex={miners:0,builders:0,work:0,cover:0}
  if(war?.restart||!seats.length)return
  const active=c=>c.getActiveBodyparts(WORK)
  const occupied=new Set(workers.map(c=>c.memory.slot))
  function help(c){
    const i=seats.findIndex((s,i)=>!occupied.has(i))
    if(i<0)return false
    occupied.add(i)
    c.memory.fSeat=i
    workers.push(c)
    status.work+=active(c)
    return true
  }
  for(const f of fields){
    const team=miners.filter(c=>c.memory.field===f.i)
      .sort((a,b)=>b.ticksToLive-a.ticksToLive)
    let left=team.reduce((n,c)=>n+active(c),0)
    const free=new Set(f.posts.map((p,i)=>i))
    for(const c of team){
      delete c.memory.fPost
      if(left-active(c)>=5 && c.ticksToLive>45 &&
          team.some(m=>m!==c&&m.pos.isNearTo(f.pos))&&help(c)){
        miners.splice(miners.indexOf(c),1)
        status.miners++
        left-=active(c)
        continue
      }
      const slot=free.has(c.memory.slot)?c.memory.slot:free.values().next().value
      if(slot!=null){c.memory.fPost=slot;free.delete(slot)}
    }
    const w=workers.find(c=>c.memory.role==='w'&&c.memory.field===f.i)
    if(!w)continue
    if(left<5&&free.size&&w.ticksToLive>80&&(!w.memory.graduated||left<3)){
      w.memory.graduated=false
      w.memory.fPost=free.values().next().value
      workers.splice(workers.indexOf(w),1)
      miners.push(w)
      status.cover++
    }else{
      status.work+=active(w)
      w.memory.graduated=true
    }
  }
  // Do not interrupt any ext/tower/storage job. Road pavers remain with
  // infrastructure because they may have a repair even without a site.
  const masons=local.filter(c=>!c.spawning&&c.memory.infra&&c.memory.role==='b')
  if(masons.length&&!sp.room.find(FIND_MY_CONSTRUCTION_SITES).length)
    for(const c of masons)if(help(c))status.builders++
}

// V19B: a delivery received during tick i becomes available at i + 1.
function gap(d,skip){
  const q=d.incoming.filter(o=>o!==skip).sort((a,b)=>a.eta-b.eta)
  let n=0,stock=d.stock,miss=0
  for(let i=0;i<12;i++){
    while(n<q.length&&q[n].eta<i)stock+=q[n++].energy
    miss+=Math.max(0,d.work-stock)
    stock=Math.max(0,stock-d.work)
  }
  return miss
}
function forecast(sp,active,loads,need,status){
  const deadline=Math.max(5,(sp.spawning?.remainingTime||0)-2)
  for(const d of active)d.incoming=[]
  let budget=0
  for(const l of loads){
    const {t,dock,delay}=l
    if(!t.memory.out)continue
    const range=t.pos.getRangeTo(sp)+delay
    l.credit=range<=deadline&&!l.close&&t.ticksToLive>range?t.store[E]:0
    budget+=l.credit
    if(!dock?.work)continue
    const eta=t.pos.getRangeTo(dock.pos)+delay
    if(eta>=t.ticksToLive)continue
    l.arrival={eta,energy:t.store[E]}
    dock.incoming.push(l.arrival)
  }
  status.loss=active.reduce((n,d)=>n+gap(d),0)
  status.risk=Number(status.loss>0)
  status.priority=0
  if(!status.loss)return
  let best,score=0
  for(const l of loads){
    const {t,dock,delay,arrival}=l
    if(!t.memory.out||budget-l.credit<need)continue
    for(const d of active){
      if(arrival&&dock!==d)continue
      const eta=t.pos.getRangeTo(d.pos)+delay
      if(eta>=11||eta>=t.ticksToLive)continue
      const avoided=Math.min(t.store[E],gap(d,arrival)-Math.max(0,(eta+1)*d.work-d.stock))
      if(avoided>score){score=avoided;best={t,d,eta}}
    }
  }
  if(!best)return
  const {t,d,eta}=best
  status.eta=eta
  status.priority=1
  status.protected=t.store[E]
  t.memory.dock=d.i
  return t
}

function install(modules){
  const patch=(key,a,b)=>{
    assert.equal(modules[key].split(a).length,2,'F hook '+key+' '+a)
    modules[key]=modules[key].replace(a,()=>b)
  }
  const adapt=(a,b)=>patch('u18adaptive',a,b)
  const scale=(a,b)=>patch('u16scale',a,b)
  // Slot zero remains a dedicated controller worker for the opening.
  adapt("add('u', home[n % home.length], n, work)","add(n===1||n===2?'w':'u', home[n % home.length], n, work)")
  adapt('        m.graduated = true','        if(m.role!==\'w\')m.graduated = true')
  adapt('    const piles = sp.room.find', `    for(const c of live)delete c.memory.fSeat
    reassign(sp,fields,seats,miners,workers,local,war)
    const piles = sp.room.find`)
  adapt('f.posts[m.memory.slot]','f.posts[m.memory.fPost??m.memory.slot]')
  adapt('seats[w.memory.slot].bay','seats[w.memory.fSeat??w.memory.slot].bay')
  adapt('seats[u.memory.slot].bay','seats[u.memory.fSeat??u.memory.slot].bay')
  adapt('const seat = seats[u.memory.slot]','const seat = seats[u.memory.fSeat??u.memory.slot]')
  adapt('!war?.restart && scaled && Memory.v13eSupplyOff','!war?.restart && controller.level>=2 && Memory.v13eSupplyOff')
  modules.u18adaptive+='\n'+reassign.toString()+'\n'
  // Existing V20 supply and marginal-gain model. Include the E early budget,
  // but never reject a seat below the minimum staffing floor.
  patch('economy','if (c.level < 3 || c.level >= 8)','if (c.level < 2 || c.level >= 8)')
  scale("const workers=live('u',36+Math.ceil(P.costs[4]*2))",`const workers=['u','w'].flatMap(role=>live(role,36+Math.ceil(P.costs[4]*2)))`)
  scale("    return job('u',slot%fields.length,slot,body(w,cap>=100*w+150?2:1,cap>=100*w+200?2:1))",`    const b=body(w,cap>=100*w+150?2:1,cap>=100*w+200?2:1)
    const travel=Math.ceil(P.costs[4]*w/b.filter(p=>p===MOVE).length)
    if(!economy.fund(work,b,costOf(b),travel,policy.mode==='expand'?20:15))return
    return job(slot===1||slot===2?'w':'u',slot%fields.length,slot,b)`)
  // A single senior miner suffices at 650 energy. Do not leave the second
  // post idle on purpose at lower caps: it buffers cargo between arrivals.
  scale('const w=alone&&cap>=650?5:cap>=550?4:3','const w=cap>=650?5:cap>=550?4:3')
  scale('l.work<6&&l.team.length','l.work<(cap>=650?5:6)&&l.team.length')
  patch('supply','seats[u.memory.slot]?.bay','seats[u.memory.fSeat??u.memory.slot]?.bay')
  patch('supply','  let best, score = Infinity',`  const priority=forecast(sp,active,loads,need,status)
  if(priority)return priority
  let best, score = Infinity`)
  modules.supply+='\n'+gap.toString()+'\n'+forecast.toString()+'\n'
  return modules
}
module.exports={install,reassign,gap,forecast}

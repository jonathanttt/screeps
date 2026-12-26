'use strict'
// Count WORK near the controller only. A worker walking to a new post is
// not proof of persistent starvation. All decisions use this player's data.
const WINDOW=150
function observe(s,now,level,work,dry,stock,progress) {
  if(s.last!==now-1 || s.level!==level || progress<s.progress || !work) {
    Object.assign(s,{last:now,level,progress,stock,work:0,dry:0,n:0,under:0,starved:null,cap:null,previous:null})
    return
  }
  s.last=now
  s.work+=work
  s.dry+=dry
  if(++s.n<WINDOW)return
  // Progress is spent energy here. Correct for inventory at the seats to
  // distinguish real deliveries from workers consuming a one-off pile.
  const received=Math.max(0,(progress-s.progress+stock-s.stock)/WINDOW)
  s.starved=Math.round(100*s.dry/s.work)
  s.under=5*s.dry>s.work ? Math.min(2,s.under+1) : 0
  s.cap=s.under===2 ? Math.ceil(Math.max(received,s.previous)+1) : null
  s.previous=received
  s.progress=progress
  s.stock=stock
  s.n=s.work=s.dry=0
}
function target(baseline,s,stock,rate){
  if(!s||s.cap==null||s.under!==2)return baseline
  // Restore the original queue immediately when a shipment is waiting.
  if(stock>=baseline*12)return baseline
  const ceiling=Math.max(10,baseline-5,s.cap,Number.isFinite(rate)?Math.ceil(rate+1):0)
  return Math.min(baseline,ceiling)
}
function sample(sp,workers,status) {
  const c=sp.room.controller
  if(c.level<3||c.level>=8||!['economy','reserve','expand'].includes(status.mode))return
  let work=0,dry=0
  for(const u of workers) {
    if(!['u','w'].includes(u.memory.role)||!u.pos.inRangeTo(c,3))continue
    const n=u.getActiveBodyparts(WORK)
    work+=n
    if(!u.store[RESOURCE_ENERGY])dry+=n
  }
  const state=Memory.v13e.seatBudget||(Memory.v13e.seatBudget={})
  observe(state,Game.time,c.level,work,dry,status.stock,c.progress)
  status.seatBudget={under:state.under,cap:state.cap,starved:state.starved}
}
function limit(baseline,status){
  const adjusted=target(baseline,status?.seatBudget,status?.stock,status?.rate)
  if(status?.seatBudget)Object.assign(status.seatBudget,{baseline,adjusted})
  return adjusted
}
module.exports={sample,limit,observe,target,WINDOW}

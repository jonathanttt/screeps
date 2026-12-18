'use strict'
// All decisions consume only local observations and the convoy's threat report.
// No simulation time, event schedule, map ID or opposing player's state is used.
const E=RESOURCE_ENERGY
const sumCost=c=>c.body.reduce((n,p)=>n+BODYPART_COST[p.type],0)
function oneCycle(crew) {
  // One generation of home production + 2 replacement 700-energy workers,
  // 1 reserver and 1 300-energy courier. Avoid counting recalled remote crews.
  let total=2350
  for(const c of crew){
    const m=c.memory
    if((m.role==='m'||m.role==='c')&&m.field<2&&!m.key?.startsWith('r')&&
        (c.spawning||c.ticksToLive>60))total+=sumCost(c)
  }
  return Math.max(4500,total)
}
function decide(b,now,level,stock,target,alarm,reserved) {
  const hasStore=stock!==null,bank=stock||0
  if(alarm)b.lastAlert=now
  const recovering=!alarm&&b.lastAlert!=null&&now-b.lastAlert<1500&&
    (now-b.lastAlert<300||!reserved||bank<target*.85)
  const phase=alarm?'alert':recovering?'recover':!hasStore?'build':
    bank<target?'save':'grow'
  // 5 WORK per senior. During emergencies limit both spawning and the
  // action budget of incumbents; keep at least one seat operating.
  const work=alarm?(bank<target*.25?5:10):recovering?(reserved?25:15):
    reserved?(level<5?35:30):20
  const rate=!hasStore?0:alarm?(bank<target?4:0):recovering?(bank<target?2:0):
    bank<target?(level<5?2:4):0
  return {phase,work,rate,target,bank}
}
function plan(sp,crew,reserved) {
  const room=sp.room,level=room.controller.level
  if(level<4&&!Memory.alert15){delete Memory.budget15;return null}
  const b=Memory.budget15||(Memory.budget15={deposits:0,withdrawals:0,credit:0})
  if(!b.cycle||Game.time-b.measured>=150){
    b.cycle=oneCycle(crew)
    b.measured=Game.time
  }
  const depot=room.storage
  const target=b.cycle*(level>=5?3:1)
  Object.assign(b,decide(b,Game.time,level,depot?depot.store[E]:null,target,!!Memory.alert15,reserved))
  b.credit=b.rate?Math.min(600,b.credit+b.rate):0
  b.throttle=b.phase==='alert'||b.phase==='recover'
  if(depot&&!b.ready)b.ready=Game.time
  if(room.energyAvailable<room.energyCapacityAvailable)b.short=(b.short||0)+1
  else b.short=0
  return b
}
// One small courier services the Spawn and Extensions from the warehouse.
// Its refill destination reservations are shared with ordinary trucks.
function supply(sp,go,used,need) {
  const room=sp.room,depot=room.storage,b=Memory.budget15
  if(!depot||!b||!need)return need
  const c=Object.values(Game.creeps).find(o=>o.memory.infra&&o.memory.role==='q'&&!o.spawning)
  if(!c)return need
  if(c.store[E]){
    const r=require('delivery').dispatch(c,sp,go,used,need)
    if(r){
      if(r.empty)go(c,depot.pos,1)
      return need-r.amount
    }
  }else if(b.throttle||b.short>=50||b.bank>=b.target){
    // New senior spawns empty a full pool in one tick. When below target
    // let ordinary trucks cover those troughs, but assist lasting shortages.
    if(!c.pos.isNearTo(depot)){go(c,depot.pos,1);return need}
    const amount=Math.min(c.store.getFreeCapacity(E),depot.store[E],need)
    if(amount&&c.withdraw(depot,E,amount)===OK){
      b.withdrawals+=amount
      go(c,sp.pos,1)
    }
  }
  return need
}
function save(tr,sp,go,forecast,overflow) {
  const depot=sp.room.storage,b=Memory.budget15,qty=tr.store[E]
  if(!depot||!b||!qty||depot.store.getFreeCapacity(E)<qty)return false
  // A previously selected truck may have been diverted to an emergency
  // refill elsewhere. Let another take its place after a bounded interval.
  const m=tr.memory
  const marked=m.save15>Game.time
  if(!marked) {
    if(m.dock!=null||m.refill||tr.ticksToLive<40)return false
    if(!overflow&&b.credit<qty)return false
    if(!overflow)b.credit-=qty
    m.save15=Game.time+2*tr.pos.getRangeTo(depot)+15
  }
  forecast.divert(tr)
  if(!tr.pos.isNearTo(depot)){go(tr,depot.pos,1);return true}
  delete m.save15
  if(tr.transfer(depot,E,qty)!==OK)return false
  b.deposits+=qty
  return 'empty'
}
module.exports={oneCycle,decide,plan,supply,save}

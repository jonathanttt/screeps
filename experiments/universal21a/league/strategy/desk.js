'use strict'
// Pay for sustainable field presence, not repeated replacement after every duel.
// Keep the bootstrapping squad cheap. HEAL and rangedAttack are simultaneous
// engine intents. Use full plain mobility, keep the healer behind other parts.
function corps(cap,contested) {
  if (cap>=1000 && contested) return {r:2,h:2}
  if (cap>=900 && !contested) return {r:3,h:1}
  if (cap>=700) return {r:2,h:1}
  if (cap>=600 && contested) return {r:3,h:0}
  if (cap>=500) return {r:1,h:1}
  return {r:Math.min(2,Math.floor(cap/200)),h:0}
}
function medic(c,force) {
  if (!c.getActiveBodyparts(HEAL)) return
  // Heal the focus of enemy fire. In a cluster multiple squad members can
  // support one wounded guard without giving up their own volley.
  let target=c, deficit=c.hitsMax-c.hits
  for (const ally of force) {
    if (ally.spawning || ally.room.name!==c.room.name || !c.pos.isNearTo(ally)) continue
    if (ally.hitsMax-ally.hits>deficit) {target=ally; deficit=ally.hitsMax-ally.hits}
  }
  c.heal(target)
}
function regroup(c,enemies) {
  const h=c.getActiveBodyparts(HEAL)
  if (!h) return false
  const gaps=enemies.filter(e=>e.getActiveBodyparts(RANGED_ATTACK) || e.getActiveBodyparts(ATTACK))
  const damage=gaps.reduce((q,e)=>{
    const d=c.pos.getRangeTo(e)
    return q+(d<=4?10*e.getActiveBodyparts(RANGED_ATTACK):0)+(d<=2?30*e.getActiveBodyparts(ATTACK):0)
  },0)
  const m=c.memory
  if (damage>12*h && c.hits<=c.hitsMax*.64) m.mend=true
  if (c.hits>=c.hitsMax*.94 || !gaps.length) delete m.mend
  if (!m.mend) return false
  if (!damage || c.fatigue) return true
  const path=PathFinder.search(c.pos,gaps.map(e=>({pos:e.pos,range:4})),
    {maxRooms:1,maxOps:120,flee:true,swampCost:10}).path
  const step=path[0]
  if (step && step.x && step.y && step.x<49 && step.y<49)
    c.move(c.pos.getDirectionTo(step))
  return true
}
function growth(level,deep) {
  return level<2 ? 0 : level===2 ? 5 : deep && level>=4 ? 14 : 8
}
function workforce(metrics,rate) {
  const gross=(metrics?.home??18)+(metrics?.inbound||0)
  // Observed productive controller deliveries bound additional WORK. Use
  // forecast gross less ordinary maintenance until enough samples exist.
  const target=Math.ceil(gross-6)
  const observed=Number.isFinite(rate) ? Math.ceil(rate+3) : target
  return Math.max(13,Math.min(30,target,Math.max(15,observed)))
}
function portfolio(deep,account,lines,guard,power,now) {
  if (!deep || power>guard || account.strikes || account.foreign ||
      account.back<4000 || account.back<2*account.paid || now-(account.last||0)>350) return false
  // Never buy a speculative claim ahead of a working neutral operation.
  const ready=lines.filter(l=>!l.avoid && l.d.work>=3 && l.d.capacity>=l.d.cycle*4)
  return ready.length>=2 || ready.some(l=>l.d.cycle<=92 && l.d.ground>=100)
}
module.exports={corps,medic,regroup,growth,workforce,portfolio}

'use strict'
// One two-extension batch at a time. A second batch requires a real
// >700 order, not just the fact that we built the first two extensions.
function review(s,x) {
  const {now,count,cap,bank,receipts}=x
  if (!s.at || s.at>now || receipts<s.base || now-s.last>1) {
    s.at=now; s.base=receipts; s.flow=0; s.streak=0
  }
  s.last=now
  if (now-s.at>=100) {
    s.flow=(receipts-s.base)/(now-s.at)
    s.streak=s.flow>=4 ? Math.min(3,s.streak+1) : 0
    s.base=receipts; s.at=now
  }
  const floor=Math.max(1800,3*cap)
  const used=x.large && now-x.large<=1500
  const reason=x.level<6?'rcl':!x.defended?'defense':x.hold?'succession':
    bank<floor?'floor':count>=12?'limit':count>=10&&!used?'unused':
    count>=10&&bank<floor+1000?'secondReserve':
    s.streak>=2?'income':x.demand&&bank>=floor+700?'demand':'observe'
  const active=reason==='income'||reason==='demand'
  const target=Math.min(x.limit,active?(count>=10?12:10):8)
  return {target,floor,bank,reason,flow:s.flow,streak:s.streak,large:x.large||null}
}
function capacity(room,state,extensions,vault,defense,crew){
  const st=Memory.v13eStatus,war=st.wartime||{},d=defense?.status
  const units=crew.filter(c=>c.memory.role==='u'&&!c.spawning)
  const x=review(state.capital||(state.capital={}),{
    now:Game.time,count:extensions.length,cap:room.energyCapacityAvailable,
    bank:vault?.store[RESOURCE_ENERGY]||0,receipts:Memory.v13e.outposts?.delivered||0,
    level:room.controller.level,limit:CONTROLLER_STRUCTURES[STRUCTURE_EXTENSION][room.controller.level]||0,
    defended:d&&d.towers>=2&&!d.deficit&&!d.threats&&!war.pause&&!war.blockRemote&&!war.restart,
    hold:state.hold||st.sustain?.reserve||units.length<2,
    demand:units.some(c=>c.ticksToLive<750),
    large:state.capital.large
  })
  st.capital=x
  return x.target
}
// Never hold up a replacement for a premium body. Only spend energy that
// the spawn already has, and size travel lead for the extra WORK.
function price(room) {
  const st=Memory.v13eStatus,c=st?.capital
  if(!c||c.bank<c.floor||st.sustain?.reserve||['defense','succession','rcl'].includes(c.reason))return 700
  return Math.min(900,Math.max(700,100*Math.floor(room.energyAvailable/100)))
}
module.exports={review,capacity,price}

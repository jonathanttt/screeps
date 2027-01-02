'use strict'
// Only settled transfers count. Remember the sender on the action square,
// since it can move or die before the event log becomes visible.
function observe(sp,flows,piles,paused){
  let state=Memory.directFlow
  if(state?.tick===Game.time&&state.id===sp.id)return
  if(!state||state.id!==sp.id||state.tick!==Game.time-1)
    state=Memory.directFlow={id:sp.id,sender:{},lines:{},samples:0}
  state.tick=Game.time
  state.samples++
  const credits={}
  for(const e of sp.room.getEventLog()){
    if(e.event!==EVENT_TRANSFER||e.data.targetId!==sp.id||e.data.resourceType!==RESOURCE_ENERGY)continue
    const i=state.sender[e.objectId]
    if(i!==undefined)credits[i]=(credits[i]||0)+e.data.amount
  }
  state.sender={}
  for(const {f,team,stored} of flows){
    if(f.j)continue
    let near=false
    for(const c of team)if(c.pos.isNearTo(f.pos)&&c.pos.isNearTo(sp)){
      near=true
      state.sender[c.id]=f.i
    }
    const l=state.lines[f.i]||(state.lines[f.i]={window:[],total:0,cut:0,credited:0,reduced:0})
    // Six completed 25-tick buckets plus the current partial bucket.
    const epoch=Math.floor(Game.time/25)
    if(l.window[l.window.length-1]?.epoch!==epoch)l.window.push({epoch,n:0})
    if(l.window.length>7)l.total-=l.window.shift().n
    const delta=credits[f.i]||0
    l.window[l.window.length-1].n+=delta
    l.total+=delta
    l.credited+=delta
    const congested=stored>=100||piles.some(p=>p.amount>=100&&p.pos.isNearTo(f.pos))
    const ready=!paused&&near&&!congested&&state.samples>150&&sp.room.energyCapacityAvailable>=400
    const rate=l.total/(150+Game.time%25+1)
    // Keep a safety margin for bursts. Release at most one six-pair car.
    l.cut=ready?Math.min(6,Math.floor(0.8*rate*(2*f.delivery+6)/50)):0
    if(l.cut>0)l.reduced++
  }
}
function adjust(f,goal,queue){
  const root=Memory.directFlow
  const l=root?.tick===Game.time&&!f.j&&root.lines[f.i]
  if(!l||!l.cut||goal<=6)return goal
  const revised=Math.max(6,goal-l.cut)
  if(queue){
    l.firstQueue??=Game.time
    l.queueTicks=(l.queueTicks||0)+Number(l.queue!==Game.time)
    l.queue=Game.time
    l.original=goal
    l.adjusted=revised
  }
  return revised
}
module.exports={observe,adjust}

'use strict'
const assert=require('node:assert/strict')
// No access to map placement or opponent ledgers. Pay attention to recent
// receipts, rather than cumulative receipts retained from a better period.
function wedge(){
  function plan(state,neighbors,book,rooms,back,now){
    if(!Number.isFinite(back)||now<650)return null
    if(!state.snap||now-state.snap.at>=100){
      const last=state.snap
      state.snap={at:now,back}
      if(!last)return null
      const rate=(back-last.back)/(now-last.at)
      state.rate=state.rate==null?rate:.55*rate+.45*state.rate
      if(state.rate>8){delete state.target;state.until=0}
    }
    if(state.rate==null||state.rate>8)return null
    const candidates=neighbors.filter(n=>{
      const b=book[n],r=rooms[n]
      return b&&!b.closed&&b.seen>=0&&r?.source&&!r.blocked&&!r.issue&&!r.foreign&&
        !(r.until>now)&&!(r.brake>now)&&now-b.seen<240
    })
    if(state.until>now&&candidates.includes(state.target))return state.target
    if(state.rate>=5||!candidates.some(n=>now-book[n].risk<220))return null
    const score=n=>{
      const a=book[n],r=rooms[n]
      return (now-(r.last??-500)<400?300:0)+Math.min(200,(r.back||0)/10)
        -Math.min(250,r.source.cost||90)-Math.min(500,now-a.risk<100?a.enemy*55:0)
        -((n===state.target&&now-(r.last??-500)>350)?420:0)
    }
    state.target=candidates.sort((a,b)=>score(b)-score(a)||a.localeCompare(b))[0]
    state.until=now+360
    return state.target
  }
  function rally(force,target,visible){
    if(!target)return
    // Keep one roving fighter. Don't abandon a convoy in contact on another lane.
    const can=force.filter(c=>{
      if(c.spawning||!c.getActiveBodyparts(RANGED_ATTACK))return false
      if(c.memory.target===target)return true
      const v=visible[c.room.name]
      return !v?.clients.some(q=>v.enemies.some(x=>(x.getActiveBodyparts(ATTACK)||
        x.getActiveBodyparts(RANGED_ATTACK))&&q.pos.getRangeTo(x)<=4))
    })
    can.sort((a,b)=>Number(b.memory.target===target)-Number(a.memory.target===target)||
      Number(b.room.name===target)-Number(a.room.name===target)||b.ticksToLive-a.ticksToLive)
    for(const c of can.slice(0,3)){
      c.memory.target=target
      c.memory.lock=Game.time+8
    }
  }
  function boost(b,target){
    if(target&&b.room===target&&b.gain>0&&b.reason!=='package'&&
        (b.role==='rm'||b.role==='rc'&&!b.d?.capacity))b.rank+=1100
    return b
  }
  return {plan,rally,boost}
}
function apply(original,reinforce){
  const m={...original,wedge:"'use strict'\nmodule.exports=("+wedge.toString().replaceAll('\r\n','\n')+")()"}
  function patch(key,x,y){
    assert.equal(m[key].split(x).length,2,x)
    m[key]=m[key].replace(x,()=>y)
  }
  patch('block',' const bids=[]',` const flank=Memory.flank ||= {}
 const pivot=require('wedge').plan(flank,neighbors,book,Memory.v13e?.outposts?.rooms||{},remote.n?.back,now)
 flank.active=pivot
 require('wedge').rally(force,pivot,visible)
 const bids=[]`)
  patch('block','const need=Math.max(siege.extra(armed,value),',
    'const need=Math.max(pivot===name?5:0,siege.extra(armed,value),')
  patch('block','if(need<=assigned||units.length>=2)continue',
    'if(need<=assigned||units.length>=(pivot===name?3:2))continue')
  patch('block','score:score+(funded?', 'score:score+(pivot===name?7800:0)+(funded?')
  patch('block','const engaged=old&&!old.closed&&','const engaged=pivot===m.target||old&&!old.closed&&')
  if(reinforce)for(const key of ['u18remote','he_u18remote']){
    patch(key,'const offer=choose(bids.filter(b=>require(\'siege\').keep(b,rooms,now)),',
      "const offer=choose(bids.filter(b=>require('siege').keep(b,rooms,now)).map(b=>require('wedge').boost(b,Memory.flank?.active)),")
  }
  return m
}
module.exports={wedge,apply}

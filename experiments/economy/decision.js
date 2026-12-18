// Runtime policy. Only use observable game state, previous deliveries and the V9 route costs.
const P=require('plan')
const E=RESOURCE_ENERGY
module.exports.loop=function(){
  const sp=Game.spawns.Spawn1, home=sp.room.name, t=Game.time
  const s=Memory.economy||(Memory.economy={mode:P.policy,room:P.rooms[1],history:[]})
  const crew=Object.values(Game.creeps)
  if(!s.switchTick){
    const room=Game.rooms[P.rooms[1]],ctrl=room&&room.controller
    const occupied=ctrl&&(ctrl.owner||ctrl.reservation)
    const denied=occupied&&occupied.username!==sp.owner.username
    const rival=room&&room.find(FIND_HOSTILE_CREEPS).length>0
    if(rival)s.lastRival=t
    let reason
    if(P.policy==='avoid'){
      if(denied||rival)reason=denied?'blocked':'contact'
    }else{
      // Count net energy crossing the home border, once per inbound trip.
      let income=0
      for(const c of crew)if(c.memory.role==='c'&&!c.spawning){
        const m=c.memory,away=c.room.name!==home
        if(away&&!m.away)m.sent=c.store[E]
        if(!away&&m.away)income+=Math.max(0,c.store[E]-(m.sent||0))
        m.away=away
      }
      const workers=crew.filter(c=>!c.spawning&&['w','u'].includes(c.memory.role)&&c.pos.inRangeTo(sp.room.controller,3))
      s.energy=(s.energy||0)+income
      s.seats=(s.seats||0)+workers.length
      s.dry=(s.dry||0)+workers.filter(c=>c.store[E]<2).length
      if(t%500===0){
        const rate=s.energy/500, dry=s.dry/Math.max(1,s.seats)
        const cheaper=P.alt.costs[2]+P.alt.costs[3]<P.costs[2]+P.costs[3]
        const pressure=!!s.lastRival&&t-s.lastRival<=500
        // Two weak windows after the first fleet has arrived. A reservation
        // against us allows immediate exit. Switching consumes a real return trip.
        const weak=t>=1500&&pressure&&cheaper&&rate<6.5&&dry>0.08
        s.weak=weak?(s.weak||0)+1:0
        s.history.push([t,Math.round(rate*100),Math.round(dry*100),pressure?1:0])
        if(s.history.length>4)s.history.shift()
        if(s.weak>=2)reason='low-throughput'
        s.energy=s.seats=s.dry=0
      }
      if(denied)reason='blocked'
    }
    if(reason){
      s.switchTick=t;s.reason=reason;s.room=P.alt.rooms[1]
      delete Memory.intel;delete Memory.dispatch
      for(const c of crew){
        delete c.memory._move
        if(c.room.name!==home)c.memory.recalling=true
      }
    }
  }
  if(!s.switchTick)return require('adaptive').loop()
  for(const c of crew)if(c.memory.recalling){
    if(c.room.name===home){delete c.memory.recalling;delete c.memory._move;continue}
    require('transit').go(c,sp.pos,1,c.memory.field===3?3:2)
  }
  return require('edgeadaptive').loop()
}

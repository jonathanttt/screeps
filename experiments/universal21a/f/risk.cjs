'use strict'
const assert=require('node:assert/strict')

// One ordinary melee adversary. The observer supplies the forecast of the
// escape route, actual fatigue, surviving parts, and the next mining window.
// Exposure is a conservative short contact estimate, not a hit guarantee.
function quote({role,power,distance,eta,margin,closing,delay,enemy,weight,moves,
                cargo,free,hits,life,cost,rate,returning}){
  const unknown=eta==null||!moves
  const speed=Math.max(1,Math.ceil(weight/Math.max(1,moves)))
  const contact=Math.max(0,distance-1)+(distance>1?enemy:0)
  const window=4+delay+Math.min(5,speed)+(closing?2:0)
  const cutoff=closing&&margin!=null&&margin<=delay+1
  const exposed=unknown?window:Math.max(0,window-contact,cutoff&&distance<=window+3?2:0)
  const damage=exposed*power
  const asset=cargo+Math.round(cost*Math.min(1,life/1500))
  // Productive time is lost only if the unit cannot finish its trip.
  // Nonlethal damage has a smaller charge than losing a body outright.
  const lethal=damage>=hits
  const loss=Math.ceil(asset*(lethal?1:.25*Math.pow(damage/Math.max(1,hits),2)))
  const gain=Math.min(free,Math.max(0,Math.min(window,life-(eta||0)))*rate)
  const truck=role==='rc'&&cargo>0
  const reason=unknown?'unknown':truck&&(returning||!free)?'loaded':
    truck&&life<=eta+10?'expiry':lethal?'lethal':
    exposed&&power>30&&(closing||distance<=4)?'fire':
    exposed&&loss>gain?'cost':exposed&&truck&&cargo>=free?'protect':'yield'
  const action=reason==='yield'?'work':truck&&!unknown?'return':'evacuate'
  return {role,action,reason,distance,eta,margin,cargo,hits,exposed,damage,loss,gain,closing}
}

function install(modules){
  const patch=(from,to)=>{
    assert.equal(modules.u18remote.split(from).length,2,'Risk hook drift '+from.slice(0,75))
    modules.u18remote=modules.u18remote.replace(from,()=>to)
  }
  patch('function monitor(sp,rooms,units,target,open,recall){',quote.toString()+
    '\nfunction monitor(sp,rooms,units,target,open,recall){'+
    '\n  const risk=Memory.v13eStatus.risk={work:0,returning:0,evacuate:0,hold:0,resumed:0,power:0,room:null,sample:null}')
  patch('    const foe=foes[0],prev=info.alarm',`    const foe=foes[0],prev=info.alarm
    if(name===target){
      risk.room=name
      risk.power=foes.reduce((n,t)=>n+t.getActiveBodyparts(ATTACK)*ATTACK_POWER,0)
    }`)
  // A loaded truck already inside our home can complete its regular unload.
  // Do not send empty replacements into a known danger zone.
  patch("      if(local)stop='hold'",`      if(local){
        if(m.role!=='rc'||!c.store[E]){stop='hold';risk.hold++}
      }`)
  patch(`        stop=review(range,a.weight,a.moves,eta,margin,approach,delay,enemy)
        if(!stop)r.working++`,`        const q=quote({role:m.role,power:foe.getActiveBodyparts(ATTACK)*ATTACK_POWER,
          distance:range,eta,margin,closing:!!approach,delay,enemy,weight:a.weight||0,moves:a.moves||0,
          cargo:c.store[E],free:c.store.getFreeCapacity(E),hits:c.hits,life:c.ticksToLive,
          cost:c.body.reduce((n,b)=>n+BODYPART_COST[b.type],0),returning:m.returning,
          rate:m.role==='rm'?c.getActiveBodyparts(WORK)*HARVEST_POWER:5})
        if(!risk.sample||q.damage/Math.max(1,q.hits)>risk.sample.damage/Math.max(1,risk.sample.hits)||
          q.damage===risk.sample.damage&&q.distance<risk.sample.distance)risk.sample=q
        if(q.action==='return'){
          m.returning=true
          risk.returning++
        }else if(q.action==='evacuate'){
          risk.evacuate++
          stop=q.reason
        }else {r.working++;risk.work++}`)
  patch('      r.resumed++','      r.resumed++;risk.resumed++')
  return modules
}
module.exports={install,quote}

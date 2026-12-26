'use strict'

// This is a counterfactual model, not a calibrated probability. Enemy body,
// tenure, and observed traffic are from our own vision only.
function success(power,hp,hostile,age){
  if(!hostile)return 100
  const us=power*hp,them=(hostile.power||3)*(hostile.hp||600)
  return Math.max(5,Math.min(95,Math.round(100*us/(us+them)-age*.06)))
}

function invest(j,sp,own,before,target,exposed,danger){
  const k={paused:false,reopenGain:0,success:100,switchCost:0,switchTarget:null,
    renewGain:null,renewRole:null,reroute:'none'}
  if(!before.ok||!before.paths)return k
  const room=sp.room,cap=room.energyCapacityAvailable
  const selected=before.remote?.choice,lines=before.remote?.fleetD||[]
  const eta=selected?.options?.find(o=>o.name===target)?.steps||65
  const travel=Math.ceil(Math.max(eta,...lines.map(l=>l.cycle/2)))
  const combat=j.guardCost/130
  const live=own.filter(c=>c.memory.remote&&c.memory.target===target&&!c.memory.withdrawn)
  const ready=c=>c.spawning||c.ticksToLive>travel+60
  const power=live.reduce((n,c)=>n+(c.memory.role==='rm'&&ready(c)?c.getActiveBodyparts(WORK):0),0)
  const capacity=live.reduce((n,c)=>n+(c.memory.role==='rc'&&ready(c)?c.getActiveBodyparts(CARRY)*50:0),0)
  const fields=Math.max(1,Math.min(2,lines.length))
  const rate=fields*5
  const restarting=!power||!capacity||before.decision?.remote==='hold'||!!selected?.options?.find(o=>o.name===target)?.stalled
  k.paused=!!target&&restarting
  k.success=exposed?success(combat,combat*200,danger,Game.time-danger.tick):100
  if(target){
    // Allow a full working lifetime less build and transit, capped by how
    // long waiting would otherwise cost us. Idle lines retain option value.
    const lost=exposed?Math.max(0,danger.until-Game.time):1200
    const delay=travel+combat*6+(power?0:24)+(capacity?0:42)
    const window=Math.max(0,Math.min(1200,lost)-delay)
    const restart=fields*450-Math.min(450*fields,power*150)+
      Math.max(0,Math.ceil((rate*(travel*2+8)-capacity)/50))*100
    k.reopenGain=Math.round((window*rate-restart)*k.success/100)
    if(exposed){
      const cover=own.some(c=>['raid','escort'].includes(c.memory.v21i)&&
        (c.spawning||c.ticksToLive>travel+90)&&c.getActiveBodyparts(ATTACK)>=3)
      const active=Math.min(rate,power*2,capacity/(travel*2+8))
      const protectedGain=Math.round(active*window*k.success/100)
      j.guardGain=cover?0:Math.max(0,k.reopenGain,protectedGain)
    }
  }

  if(!j.due)return k
  const price=j.reserve,role=j.due
  k.renewRole=role
  const horizon=1200
  let gain=0
  if(role==='rc'){
    const l=lines.find(q=>q.id===j.line)
    if(l&&l.cycle>0){
      const pairs=price/100,lead=Math.ceil(l.cycle/2)+pairs*6+12
      const spare=live.filter(c=>c.memory.role==='rc'&&c.memory.line===l.id&&
        (c.spawning||c.ticksToLive>lead)).reduce((n,c)=>n+c.getActiveBodyparts(CARRY)*50,0)
      const load=Math.min(pairs*50,Math.max(0,Math.min(5,l.work*2)*l.cycle-spare))
      // Include incomplete trips, observed uptime and competition for the
      // Spawn. Allow normal dispatch to reassess rejected bids next tick.
      const availability=exposed?k.success/100:k.paused?.35:.85
      gain=load*Math.floor((horizon-pairs*6)/l.cycle)*availability
    }
  }else{
    const mine=role==='m',i=j.field,[x,y]=before.paths.sources[i]
    const dist=before.paths.costs[i],pos=room.controller.pos
    const route=Math.max(Math.abs(x-pos.x)-3,Math.abs(y-pos.y)-3,dist-before.paths.costs[4])
    const lead=mine?24+Math.ceil(2.5*dist)+24:36+dist+18
    const parts=own.filter(c=>!c.memory.remote&&c.memory.role===role&&c.memory.field===i&&
      (c.spawning||c.ticksToLive>lead)).reduce((n,c)=>n+c.getActiveBodyparts(mine?WORK:CARRY),0)
    const rate=mine?2:50/(route*2+6)
    gain=Math.max(0,Math.min(10-parts*rate,rate*(mine?5:6)))*(horizon-lead)
  }
  // Charging the fraction of economic life spent overlapping a predecessor
  // discourages speculative renewal on a nearly supplied line.
  k.renewGain=Math.round(gain-price-price*(j.eta||0)/1500)
  if(k.renewGain<=0&&(j.eta!=null||role==='rc')){
    Object.assign(j,{reason:'free',floor:false,due:null,eta:null,reserve:0})
    delete j.field
    delete j.line
  }
  return k
}

function toll(active,alternative,units){
  const busy=units.filter(c=>c.memory.target===active.name&&!c.memory.withdrawn&&
    ['rm','rc'].includes(c.memory.role))
  // Loaded units can finish delivery. Charge only detour time and unlikely
  // redeployments, not the freight itself or the full sunk purchase cost.
  const stranded=busy.reduce((n,c)=>n+(!c.spawning&&
    c.ticksToLive<active.steps+alternative.steps+80?120:30),0)
  const delay=active.steps+alternative.steps+45
  const lost=delay*Math.max(active.stalled?1:2,active.rate)
  const setup=alternative.steps*2+Math.min(600,alternative.age*3)
  return Math.round(lost+stranded+setup+(active.stalled?0:Math.max(700,active.net*.35)))
}
function choose(original,rows,prior,now,since,open,recall,units){
  const k=Memory.v21i.k
  const active=rows.find(q=>q.name===prior)
  const ranked=rows.filter(q=>q!==active).map(q=>({q,cost:active?toll(active,q,units):0}))
    .sort((a,b)=>(b.q.score-b.cost)-(a.q.score-a.cost))
  if(!active||!ranked.length||recall){
    const result=original(rows,prior,now,since,open,recall)
    k.reroute=result.switched?'switch':result.target?'stay':'none'
    return result
  }
  const {q,cost}=ranked[0]
  k.switchTarget=q.name
  k.switchCost=cost
  const gain=q.score-active.score
  const change=open&&now-since>=(active.stalled?450:1400)&&gain>cost
  const choice=original(rows,change?q.name:prior,now,now,open,recall)
  choice.gain=gain
  choice.toll=cost
  choice.switched=change
  if(change)choice.reason='redirect'
  else if(gain>0&&open&&now-since>=1400)choice.reason='protect'
  k.reroute=change?'switch':gain>0?'defer':'stay'
  return choice
}
module.exports={invest,toll,choose,success}

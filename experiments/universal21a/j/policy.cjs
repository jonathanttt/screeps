'use strict'

// A room-level reservation for one Spawn. The preceding tick's civilian
// roster and visible traffic are available before I4 places military bids.
function begin(sp,own,before,target,exposed,danger) {
  const paths=before.paths,room=sp.room,cap=room.energyCapacityAvailable
  const plan={floor:false,work:0,reserve:0,due:null,eta:null,guardGain:0,
    guardCost:cap>=520?520:390,reason:'opening'}
  if(!before.ok||!paths)return plan
  const home=own.filter(c=>c.room.name===room.name&&!c.memory.remote&&c.memory.v13e)
  const count=(a,part)=>a.reduce((n,c)=>n+c.getActiveBodyparts(part),0)
  const hasBudget=cap>=650&&room.controller.level>=3
  const choices=[]
  for(const [i,[x,y]] of paths.sources.entries()){
    const dist=paths.costs[i],pos=room.controller.pos
    const delivery=Math.max(Math.abs(x-pos.x)-3,Math.abs(y-pos.y)-3,dist-paths.costs[4])
    // Keep 65% of steady-state delivery plus at least one truck per
    // field. Leave the rest of the fleet to the adaptive controller.
    const minCarry=Math.min(18,Math.max(3,Math.ceil(.65*(delivery*2+6)/5)))
    for(const role of ['m','c']){
      const mine=role==='m',required=mine?5:minCarry,part=mine?WORK:CARRY
      const team=home.filter(c=>c.memory.role===role&&c.memory.field===i)
      const lead=mine?24+Math.ceil(2.5*dist)+24:36+dist+18
      const live=team.filter(c=>c.spawning||c.ticksToLive>lead)
      const future=count(live,part)
      if(mine)plan.work+=future
      if(!hasBudget||future>=required)continue
      const atRisk=team.filter(c=>!c.spawning&&c.ticksToLive<=lead)
        .sort((a,b)=>a.ticksToLive-b.ticksToLive)
      let eta=null,n=count(team,part)
      if(n>=required)for(const c of atRisk){
        n-=c.getActiveBodyparts(part)
        if(n<required){eta=c.ticksToLive;break}
      }
      choices.push({role,field:i,eta,price:mine?650:600,
        priority:(eta==null?0:eta-lead+150)+(mine?0:10)})
    }
  }
  const floor=choices.sort((a,b)=>a.priority-b.priority)[0]
  if(floor){
    Object.assign(plan,{floor:true,reason:floor.eta==null?'home':'succession',due:floor.role,
      eta:floor.eta,reserve:floor.price,field:floor.field})
  }else plan.reason='free'

  let rate=0,travel=0
  for(const line of before.remote?.fleetD||[]){
    if(!(line.cycle>0&&line.miners))continue
    const cars=own.filter(c=>c.memory.role==='rc'&&!c.memory.withdrawn&&c.memory.line===line.id&&c.memory.target===target)
    const pairs=Math.min(7,Math.floor(cap/100))
    const lead=Math.ceil(line.cycle/2)+pairs*6+12
    const future=count(cars.filter(c=>c.spawning||c.ticksToLive>lead),CARRY)*50
    const due=cars.filter(c=>!c.spawning&&c.ticksToLive<=lead).sort((a,b)=>a.ticksToLive-b.ticksToLive)[0]
    // Require expected steady traffic to repay a replacement even if
    // today's transient ground pile disappears.
    const demand=Math.min(5,line.work*2)*line.cycle
    const payoff=Math.max(0,Math.min(pairs*50,demand-future))*Math.floor(1200/line.cycle)
    if(hasBudget&&due&&!plan.floor&&payoff>pairs*100&&
       before.decision?.remote==='open'&&(plan.eta==null||due.ticksToLive<plan.eta)){
      Object.assign(plan,{reason:'succession',reserve:pairs*100,due:'rc',line:line.id,eta:due.ticksToLive})
    }
    travel=Math.max(travel,Math.ceil(line.cycle/2))
    rate+=Math.min(5,line.work*2,count(cars,CARRY)*50/line.cycle)
  }
  if(exposed){
    // Estimate protected throughput after travel, discounted to 35%.
    // A live raider already reassigned to this line covers the same risk.
    const remaining=Math.min(600,Math.max(0,(danger.until||0)-Game.time-travel-24))
    const covered=own.some(c=>['raid','escort'].includes(c.memory.v21i)&&
      (c.spawning||c.ticksToLive>travel+50)&&c.getActiveBodyparts(ATTACK))
    plan.guardGain=covered?0:Math.floor(.35*remaining*rate)
  }
  return plan
}

// Request exactly the planned field, counting any incoming replacement.
// Preserve the original low-energy bootstrap after a complete collapse.
function local(crew,sp){
  const j=Memory.v21i.j
  if(!j.floor||!crew.some(c=>c.memory.role==='m')||!crew.some(c=>c.memory.role==='c'))return
  const role=j.due,field=j.field
  const team=crew.filter(c=>c.memory.role===role&&c.memory.field===field)
  let slot=0
  while(team.some(c=>c.memory.slot===slot))slot++
  const body=role==='m'?[WORK,WORK,WORK,WORK,WORK,CARRY,MOVE,MOVE]:
    [...Array(6).fill(CARRY),...Array(6).fill(MOVE)]
  const key=role+field+'-'+slot
  return {name:key+'-'+Game.time,memory:{role,field,slot,key},body,scaled:true}
}

function military(j,tag){
  if(j.floor||j.due)return j.reason
  if(tag==='escort'){
    if(j.guardGain<=j.guardCost)return j.reason='escort-roi'
    j.reason='escort'
  }
}
module.exports={begin,local,military}

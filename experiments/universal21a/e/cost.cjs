'use strict'

// Passive observer for single-spawn matches. Costs are
// charged once when a new spawning creep appears, even if it never emerges.
// An existing creep changing jobs or crossing a border is not another birth.
function create(rooms,players,owner,C,initialLabs=[]){
  const homes=players.map(p=>rooms[p.room])
  const scores=homes.map(()=>({
    spawn:0,cars:0,homeCars:0,remoteCars:0,upgraderSpawn:0,
    homeCarCount:0,remoteCarCount:0,upgraderCount:0,
    build:0,repair:0,tower:0,upgrade:0,
    workTicks:0,emptyWork:0,rangeWork:0,usedWork:0
  }))
  const born=new Set(),controllers=new Map()
  // The engine emits no boost event. Lab reactions cost no energy. Compare
  // consecutive inventories adjusted for actual transfer and withdraw logs.
  // Fixtures starting with pre-stocked labs must supply their T0 state.
  let labs=new Map()
  function rememberLab(map,o){
    const i=owner(o)
    if(i>=0)map.set(o._id,{i,energy:o.store.energy||0})
  }
  for(const o of initialLabs)if(o.type==='lab')rememberLab(labs,o)
  let previous=new Map(),last=0
  function step(tick,all,logs,mem){
    if(tick!==last+1)throw Error('Missing cost observation')
    last=tick
    const live=new Map(),nextLabs=new Map()
    for(const o of all){
      if(o.type==='lab'){rememberLab(nextLabs,o);continue}
      if(o.type==='controller')controllers.set(o.room,o)
      if(o.type!=='creep'&&o.type!=='tower')continue
      const a=previous.get(o._id),i=a?.i??owner(o)
      if(i<0)continue
      if(o.type==='tower'){live.set(o._id,{o,i});continue}
      const m=mem[i]?.creeps?.[o.name]
      const work=a?.work??o.body.reduce((n,b)=>n+Number(b.type===C.WORK),0)
      live.set(o._id,{o,i,work,role:m?.role})
      if(o.spawning&&!born.has(o._id)){
        born.add(o._id)
        const s=scores[i],cost=o.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
        s.spawn+=cost
        if(m?.role==='c'||m?.role==='rc'){
          s.cars+=cost
          // V10 fields 0/1 are home, 2/3 are remote. Use birth assignment
          // only: reroutes and subsequent transfers do not change the bill.
          if(m.role==='rc'||(players[i].version==='V10'&&m.field>=2)){
            s.remoteCars+=cost;s.remoteCarCount++
          }else{
            s.homeCars+=cost;s.homeCarCount++
          }
        }
        if(m?.role==='u'){s.upgraderSpawn+=cost;s.upgraderCount++}
      }
    }
    // Count available WORK at the start of the action tick, not the end.
    // The engine projection includes part types but not individual hits.
    // Empty at start need not imply idle: transfers can feed that tick.
    for(const a of previous.values()){
      const {o,i,work}=a
      if(o.type!=='creep'||o.spawning||o.room!==homes[i])continue
      const role=mem[i]?.creeps?.[o.name]?.role??a.role
      if(role!=='u')continue
      a.upgrader=true
      const s=scores[i],ctrl=controllers.get(o.room)
      s.workTicks+=work
      if(!o.store?.energy)s.emptyWork+=work
      if(ctrl&&Math.max(Math.abs(o.x-ctrl.x),Math.abs(o.y-ctrl.y))<=3)s.rangeWork+=work
    }
    for(const [j,raw] of logs.entries()){
      if(!raw||raw==='[]')continue
      for(const {event,objectId,data} of Array.isArray(raw)?raw:JSON.parse(raw)){
        if(labs.size&&event===C.EVENT_TRANSFER&&data.resourceType===C.RESOURCE_ENERGY){
          const from=labs.get(objectId),to=labs.get(data.targetId)
          if(from)from.energy-=data.amount
          if(to)to.energy+=data.amount
        }
        const a=previous.get(objectId)
        if(!a||homes[a.i]!==rooms[j])continue
        const s=scores[a.i]
        if(event===C.EVENT_UPGRADE_CONTROLLER){
          s.upgrade+=data.energySpent
          if(a.upgrader)s.usedWork+=data.energySpent
        }else if(event===C.EVENT_BUILD)s.build+=data.amount
        else if(event===C.EVENT_REPAIR)s.repair+=data.energySpent
        else if(a.o.type==='tower'&&(event===C.EVENT_ATTACK||event===C.EVENT_HEAL))
          s.tower+=C.TOWER_ENERGY_COST
      }
    }
    for(const [id,before] of labs){
      const after=nextLabs.get(id),s=scores[before.i]
      const spent=before.energy-after?.energy
      if(after?.i!==before.i||!(spent>=0)||spent%C.LAB_BOOST_ENERGY){
        // Never treat a destroyed lab's remaining inventory as boost spend.
        s.labIncomplete=true
      }else if(spent)s.boostEnergy=(s.boostEnergy||0)+spent
    }
    if(tick===1)for(const [id,a] of nextLabs)if(!labs.has(id))scores[a.i].labIncomplete=true
    labs=nextLabs
    previous=live
  }
  return {step,snapshot:()=>scores.map(s=>({...s}))}
}
module.exports={create}

'use strict'
// V12 tiered fleet scaling, direct extension charging, and lead-time miner
// succession. Unlocks the full 10 energy/tick capacity of reserved remote
// sources while cutting active creep count in half at RCL 3-4.
const E=RESOURCE_ENERGY
const repeat=(part,n)=>Array(n).fill(part)
const costOf=body=>body.reduce((s,p)=>s+BODYPART_COST[p],0)
const parts=(c,type)=>c.body.filter(b=>b.type===type).length

function reservedRemote(intel,sp){
  if(intel&&intel.reservation===sp.owner.username)Memory.remoteReserved=true
  if(intel&&intel.blocked)Memory.remoteReserved=false
  return Boolean(Memory.remoteReserved&&intel&&!intel.blocked)
}
function targetCarry(f,reserved){
  const rate=f.j?(reserved?10:5):10
  const oneWay=f.j?Math.max(f.delivery,f.weight):f.delivery
  const roundTrip=oneWay*2+(f.j?12:6)
  return Math.min(36,Math.max(6,Math.ceil(roundTrip*rate/50)))
}
function minerBody(f,cap,emergency){
  if(emergency||cap<650)return [WORK,WORK,CARRY,MOVE]
  if(f.j){
    if(cap>=700)return [...repeat(WORK,5),CARRY,...repeat(MOVE,3)]
    return [...repeat(WORK,4),CARRY,...repeat(MOVE,2)]
  }
  return [...repeat(WORK,5),CARRY,...repeat(MOVE,2)]
}
function truckBody(cap,emergency){
  if(emergency||cap<600)return [...repeat(CARRY,3),...repeat(MOVE,3)]
  return [...repeat(CARRY,6),...repeat(MOVE,6)]
}
function upgraderBody(cap){
  if(cap>=700)return [...repeat(WORK,5),...repeat(CARRY,2),...repeat(MOVE,2)]
  if(cap>=650)return [...repeat(WORK,5),CARRY,...repeat(MOVE,2)]
  return [WORK,WORK,CARRY,MOVE]
}
function planSpawn({crew,sp,mask,order,fields,P,intel}){
  const room=sp.room,cap=room.energyCapacityAvailable,level=room.controller.level
  // Preserve exact V10 opening until RCL 3 with 7+ extensions is online.
  if(level<3||cap<650)return null
  const open=i=>i<2||!!(mask&(1<<i))
  const reserved=reservedRemote(intel,sp)
  const minersByField=[0,1,2,3].map(i=>crew.filter(c=>c.memory.role==='m'&&c.memory.field===i))
  const trucksByField=[0,1,2,3].map(i=>crew.filter(c=>c.memory.role==='c'&&c.memory.field===i))
  const homeTrucks=trucksByField[0].length+trucksByField[1].length

  // 1. Emergency recovery only when Spawn+Extensions cannot afford a senior miner and home has 0 miners.
  for(const i of [0,1]){
    if(!minersByField[i].length&&room.energyAvailable<650&&homeTrucks===0){
      const body=[WORK,WORK,CARRY,MOVE]
      return {body,name:`m${i}-0-${Game.time}`,memory:{key:`m${i}-0`,role:'m',field:i,slot:0}}
    }
  }
  if(!homeTrucks){
    const body=[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE]
    return {body,name:`c0-0-${Game.time}`,memory:{key:'c0-0',role:'c',field:0,slot:0}}
  }

  // 2. Priority infrastructure (e.g. 650e CLAIM reservist or builder when needed).
  if(order&&costOf(order.body)<=cap&&(order.memory.role==='v'||crew.length>=10))return order

  // 3. Miners: 1 senior 5-WORK miner per home source and per reserved remote source,
  //    alternating post slot (0 <-> 1) on pre-spawn so incoming and outgoing miners never block each other.
  for(const f of fields){
    if(!open(f.i))continue
    const useSenior=cap>=650&&(!f.j||reserved)
    const team=minersByField[f.i]
    if(useSenior){
      const body=minerBody(f,cap,false)
      const lead=body.length*CREEP_SPAWN_TIME+(P.steps?.[f.i]||Math.ceil(f.weight*0.85))+20
      const activeWork=team.filter(c=>c.spawning||c.ticksToLive>lead).reduce((n,c)=>n+parts(c,WORK),0)
      if(activeWork<5&&team.length<2){
        const slot=team.some(c=>c.memory.slot===0)?1:0
        const key=`${f.j?'r':''}m${f.i}-${slot}`
        return {body,name:`${key}-${Game.time}`,memory:{key,role:'m',field:f.i,slot},scaled:true}
      }
    }else if(!team.some(c=>parts(c,WORK)>=4&&(c.spawning||c.ticksToLive>60))){
      const maxSlots=f.j?2:3
      for(let s=0;s<maxSlots;s++){
        const key=`${f.j?'r':''}m${f.i}-${s}`
        if(!team.some(c=>c.memory.key===key)){
          const body=f.j&&s===1?[WORK,CARRY,CARRY,MOVE]:[WORK,WORK,CARRY,MOVE]
          return {body,name:`${key}-${Game.time}`,memory:{key,role:'m',field:f.i,slot:s}}
        }
      }
    }
  }

  // 4. Haulers: size by active CARRY capacity matching actual 10/tick reserved output.
  const fieldDeficit=fields.filter(f=>open(f.i)&&minersByField[f.i].length).map(f=>{
    const lead=36+(P.steps?.[f.i]||20)
    const carryNow=trucksByField[f.i].filter(c=>c.spawning||c.ticksToLive>lead)
      .reduce((n,c)=>n+parts(c,CARRY),0)
    const goal=targetCarry(f,reserved)
    return {f,carryNow,goal,ratio:carryNow/goal}
  }).filter(x=>x.carryNow<x.goal).sort((a,b)=>a.ratio-b.ratio||a.f.i-b.f.i)

  if(fieldDeficit.length){
    const {f}=fieldDeficit[0]
    const body=truckBody(cap,false)
    let slot=0
    const usedSlots=new Set(trucksByField[f.i].filter(c=>c.spawning||c.ticksToLive>45).map(c=>c.memory.slot))
    while(usedSlots.has(slot))slot++
    const key=`${f.j?'r':''}c${f.i}-${slot}`
    return {body,name:`${key}-${Game.time}`,memory:{key,role:'c',field:f.i,slot},scaled:body.length>6}
  }

  // 5. Remaining infra (road paver / mason) before adding more upgraders.
  if(order&&costOf(order.body)<=cap)return order

  // 6. Upgraders: scale to 5-WORK senior seats up to sustainable WORK budget.
  const workers=crew.filter(c=>c.memory.role==='u'||c.memory.role==='w')
  const workNow=workers.filter(c=>c.spawning||c.ticksToLive>35).reduce((n,c)=>n+parts(c,WORK),0)
  const maxWork=reserved?45:30
  const maxSeats=cap>=650?10:14
  if(workNow<maxWork&&workers.filter(c=>c.spawning||c.ticksToLive>35).length<maxSeats){
    const body=upgraderBody(cap)
    const usedSeats=new Set(workers.filter(c=>c.spawning||c.ticksToLive>35).map(c=>c.memory.slot))
    let slot=0
    while(usedSeats.has(slot)&&slot<14)slot++
    if(slot<14){
      const key=`u${slot%2}-${slot}`
      return {body,name:`${key}-${Game.time}`,memory:{key,role:'u',field:slot%2,slot},scaled:body.length>4}
    }
  }
  return {idle:true}
}

// Direct truck charging of Spawn + Extensions so bigger RCL 3-4 bodies spawn
// without waiting on a mason withdraw-transfer shuttle.
function fillEnergy(tr,sp,go,base,usedExt){
  const cargo=tr.store[E]
  if(!cargo)return false
  const spFree=sp.store.getFreeCapacity(E)
  if(spFree>0&&tr.pos.isNearTo(sp)){
    const n=Math.min(spFree,cargo)
    if(tr.transfer(sp,E,n)===OK){
      Memory.extCharged=(Memory.extCharged||0)
      return n===cargo?'empty':'transferred'
    }
  }
  const exts=sp.room.find(FIND_MY_STRUCTURES,{filter:s=>s.structureType===STRUCTURE_EXTENSION&&s.store.getFreeCapacity(E)>0&&!usedExt.has(s.id)})
  const adjExt=exts.find(s=>tr.pos.isNearTo(s))
  if(adjExt){
    const n=Math.min(adjExt.store.getFreeCapacity(E),cargo)
    if(tr.transfer(adjExt,E,n)===OK){
      usedExt.add(adjExt.id)
      Memory.extCharged=(Memory.extCharged||0)+n
      return n===cargo?'empty':'transferred'
    }
  }
  if(spFree>0&&(!exts.length||tr.pos.getRangeTo(sp)<=tr.pos.getRangeTo(exts[0]))){
    go(tr,base,1)
    return 'moving'
  }
  if(exts.length){
    exts.sort((a,b)=>tr.pos.getRangeTo(a)-tr.pos.getRangeTo(b))
    usedExt.add(exts[0].id)
    go(tr,exts[0].pos,1)
    return 'moving'
  }
  return false
}

module.exports={reservedRemote,targetCarry,planSpawn,fillEnergy,costOf,parts}

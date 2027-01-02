'use strict'
// Production adapter. Only spend on optional industry after the other desks.
const E=RESOURCE_ENERGY
function observe(sp,crew,status){
  const room=sp.room,now=Game.time,ctrl=room.controller,stock=room.storage?.store[E]||0
  let h=Memory.live22
  if(!h||h.room!==room.name||h.tick!==now-1)
    h=Memory.live22={room:room.name,start:now,paid:0,busy:0,local:0,rows:[]}
  h.tick=now
  const birth=sp.spawning?.name
  if(birth){
    h.busy++
    const unit=Game.creeps[birth]
    if(unit&&birth!==h.birth){
      h.paid+=unit.body.reduce((s,p)=>s+BODYPART_COST[p.type],0)
      h.birth=birth
    }
  }else delete h.birth
  const sources=room.find(FIND_SOURCES).map(s=>s.id)
  for(const e of room.getEventLog()){
    if(e.event===EVENT_HARVEST&&sources.includes(e.data.targetId)&&Game.getObjectById(e.objectId)?.my)
      h.local+=e.data.amount
  }
  const remote=Memory.v13e.outposts||{},rooms=Object.values(remote.rooms||{})
  const back=remote.delivered||0
  if((now-h.start)%250===0){
    h.rows.push({tick:now,busy:h.busy,paid:h.paid,local:h.local,back})
    if(h.rows.length>4)h.rows.shift()
  }
  const start=h.rows[0],span=Math.max(1,now-start.tick)
  const money=Math.max(0,back-start.back)
  const rate=x=>Math.round(100*x/span)/100
  const active=rooms.filter(i=>now-i.lastUnload<=250&&!i.blocked).length
  const risk=status.defense.threats&&!ctrl.safeMode?3:0
  const war=status.wartime
  const safety=war.pause?'emergency':war.restart||war.blockRemote?'rebuild':null
  const floor=crew.filter(c=>!c.memory.remote&&c.memory.role==='m'&&!c.spawning&&c.ticksToLive>60).length<sources.length
  const policy=require('v22Director').decide({
    level:ctrl.level,age:now-h.start,demand:20,net:rate(h.local-start.local+money-h.paid+start.paid),
    externalNet:rate(money),load:rate(100*(h.busy-start.busy)),active,
    sites:rooms.filter(i=>!i.blocked&&i.value>0&&now-i.seen<180).length,
    risk,stock,replace:room.energyCapacityAvailable*2,floor,safety,
    gap:(ctrl.progressTotal||0)-(ctrl.progress||0),total:ctrl.progressTotal||0,baseWork:20,baseBuffer:2800
  })
  status.v22={mode:policy.mode,reason:policy.reason,net:policy.net,load:policy.load,
    active,inbound:rate(money),home:rate(h.local-start.local),paid:rate(h.paid-start.paid),span,
    invest:policy.invest,stock,buffer:policy.buffer}
  return {policy,stock,war,floor}
}
function run(sp,crew,status){
  const {policy,stock,war,floor}=observe(sp,crew,status)
  const room=sp.room,v=room.storage,now=Game.time,d=status.v22
  const mine=room.find(FIND_MINERALS)[0]
  if(!mine||room.controller.level<6||!v?.my){d.industry='no-access';return}
  const kind=mine.mineralType,amount=v.store[kind]||0
  d.resource=kind
  d.stockpile=amount
  d.remaining=mine.mineralAmount
  const buildings=room.find(FIND_MY_STRUCTURES)
  const extractor=buildings.find(b=>b.structureType===STRUCTURE_EXTRACTOR&&b.pos.isEqualTo(mine)&&b.isActive())
  const labs=buildings.filter(b=>b.structureType===STRUCTURE_LAB&&b.isActive())
  d.labs=labs.length
  d.terminal=!!room.terminal?.my
  d.products=Object.keys(REACTIONS[kind]||{}).filter(r=>(v.store[r]||0)>=5).map(r=>REACTIONS[kind][r])
  // Protect energy payroll. A small first stockpile does not authorize trades,
  // claiming, new labs or spending someone else's reaction inputs.
  const cap=d.products.length&&d.labs>=3?1500:300
  const safe=!war.pause&&!war.blockRemote&&!war.restart&&!status.defense.threats&&!status.defense.deficit
  const budget=safe&&!floor&&!status.sustain?.reserve&&stock>=policy.buffer&&
    d.span>=250&&d.inbound>=2&&d.net>=12&&policy.invest&&v.store.getFreeCapacity()>5000
  const workers=crew.filter(c=>c.memory.role==='ore')
  const site=room.find(FIND_MY_CONSTRUCTION_SITES).find(o=>o.structureType===STRUCTURE_EXTRACTOR)
  d.industry=!safe?'defense':amount>=cap?'quota':!mine.mineralAmount?'depleted':!budget?'bank':
    extractor?'mine':site?'build':'plan'
  if(d.industry==='build')Memory.live22.allowBuild=now
  const move=(c,to)=>c.moveTo(to,{range:1,maxRooms:1,reusePath:10})
  for(const c of workers){
    if(c.spawning||war.pause||c.memory.evacHome)continue
    const n=c.store[kind]||0
    if(n&&(c.memory.returning||!c.store.getFreeCapacity()||c.ticksToLive<90||n+amount>=cap||d.industry!=='mine')){
      c.memory.returning=true
      if(!c.pos.isNearTo(v))move(c,v)
      else if(c.transfer(v,kind)===OK)c.memory.returning=false
    }else if(d.industry==='mine'&&c.ticksToLive>=90){
      if(!c.pos.isNearTo(mine))move(c,mine)
      else if(!extractor.cooldown)c.harvest(mine)
    }else if(!safe&&c.pos.getRangeTo(v)>3)c.moveTo(v,{range:3,maxRooms:1,reusePath:6})
  }
  if(room.energyAvailable<room.energyCapacityAvailable||sp.spawning||Memory.v13e.lastSpawn===now)return
  if(d.industry==='plan'&&now%25===0&&!room.find(FIND_MY_CONSTRUCTION_SITES).length)
    d.siteCode=room.createConstructionSite(mine.pos,STRUCTURE_EXTRACTOR)
  if(d.industry==='mine'&&!workers.length&&room.energyAvailable>=600&&
     !room.find(FIND_MY_CONSTRUCTION_SITES).length&&!status.succession?.due){
    const body=[WORK,WORK,WORK,CARRY,CARRY,MOVE,MOVE,MOVE,MOVE]
    d.order=require('colony').spawn(sp,body,'ore-'+now,{memory:{role:'ore',infra:true}})
  }
}
module.exports={run}

'use strict'
// The room-level offer never buys a guard directly. The combat controller
// gets first refusal on the following tick and can reassign an existing unit.
function book(){
 return Memory.pInfra||(Memory.pInfra={requests:{},roadSites:0,escortSpend:0,escortCount:0})
}
function stats(n){
 const {roadSites,escortCount,escortSpend,lastRoad,lastEscort}=book()
 n.infra={roadSites,escortCount,escortSpend,lastRoad,lastEscort}
}
function purchased(name,cost){
 const b=book(),q=b.requests[name]
 if(!q||q.until<Game.time)return
 b.escortCount++;b.escortSpend+=cost
 b.lastEscort={at:Game.time,name,cost}
 delete b.requests[name]
}
// Count traversals, not ticks stuck on a swamp. A fully mobile empty truck
// receives no benefit from a road. Ignore tiles without a builder in reach.
function roadOffer({sp,name,info,team,all,now}){
 const heat=info.pSwamp||(info.pSwamp={})
 for(const c of team){
  if(c.spawning||c.memory.role!=='rc'||!c.store[RESOURCE_ENERGY])continue
  const {room,pos,memory:m}=c
  const id=room.name+'-'+pos.x+'-'+pos.y
  if(m.pStep===id)continue
  m.pStep=id
  if(!c.fatigue||pos.x<2||pos.x>47||pos.y<2||pos.y>47||
     room.getTerrain().get(pos.x,pos.y)!==TERRAIN_MASK_SWAMP)continue
  if(room!==sp.room&&(room.name!==name||!team.some(t=>t.memory.role==='rm'&&!t.spawning&&t.pos.inRangeTo(c,3))))continue
  const moves=c.getActiveBodyparts(MOVE)
  if(!moves)continue
  const tile=heat[id]||(heat[id]={room:room.name,x:pos.x,y:pos.y,count:0,total:0,first:now})
  tile.count++;tile.total+=Math.min(4,Math.ceil(c.fatigue/(2*moves)));tile.last=now
 }
 let best
 for(const [id,t] of Object.entries(heat)){
  if(now-t.last>650){delete heat[id];continue}
  if(t.count<4||t.skip>now||now-t.last>180||info.foreign)continue
  const r=Game.rooms[t.room]
  if(!r||r.controller?.owner&&!r.controller.my)continue
  if(r===sp.room&&sp.room.controller.level<3)continue
  if(r.find(FIND_MY_CONSTRUCTION_SITES).some(s=>s.structureType===STRUCTURE_ROAD))continue
  if(r.lookForAt(LOOK_STRUCTURES,t.x,t.y).length||r.lookForAt(LOOK_CONSTRUCTION_SITES,t.x,t.y).length){t.skip=now+300;continue}
  // Estimate loaded crossings on established routes over a 9,000-tick
  // useful life. Charge one paver if the home room has none.
  const cost=1500+(r===sp.room&&!Object.values(Game.creeps).some(c=>c.memory.role==='d')?300:0)
  const flow=all.reduce((n,l)=>n+Math.min(l.d.work*2,info.reserved?10:5,l.d.capacity/Math.max(1,l.d.cycle)),0)
  const cycle=Math.max(1,info.cycle||150)
  const visits=Math.min((t.count-1)/Math.max(1,now-t.first),team.filter(c=>c.memory.role==='rc').length/cycle)
  const delay=t.total/t.count
  const value=Math.floor(9000*visits*delay*Math.min(flow,350/cycle))
  if(value>cost&&(!best||value-cost>best.value-best.cost))best={id,value,cost,delay}
 }
 return best
}
function quote(ctx){
 const {sp,name,info,team,guard,power,now}=ctx
 const road=roadOffer(ctx)
 info.pRoad=road||null
 const cap=sp.room.energyCapacityAvailable
 const exposed=team.filter(c=>!c.spawning&&!c.memory.withdrawn&&c.room.name===name)
 const assets=exposed.reduce((n,c)=>n+c.store[RESOURCE_ENERGY]+Math.floor(c.body.reduce((s,b)=>s+BODYPART_COST[b.type],0)*c.ticksToLive/1500),0)
 const alarm=power>guard||(!guard&&now-info.alarmAt<100)
 const shortage=Math.max(0,power-guard)
 const strength=Math.min(3,Math.floor(cap/200))
 const armor=power?Math.max(0,Math.min(2,Math.floor((cap-600)/60))):0
 const escortCost=alarm&&assets&&strength&&shortage<=strength+1?
   (power?strength:Math.min(strength,2))*200+armor*60:0
 const safety=escortCost?Math.min(.9,(guard+strength)/(power+1)):0
 const protectedFlow=Math.min(5,info.back/Math.max(150,now-(info.period?.at??0)))
 const escortGain=escortCost?Math.floor((assets+protectedFlow*160)*safety*(power?.85:.45)):0
 info.pGuard=escortCost
 return {roadCost:road?.cost||0,savedCycle:road?.delay||0,roadGain:road?.value||0,escortCost,escortGain,safety}
}
function enact({name,info,now,road,escort,n}){
 const b=book()
 if(!info.until&&escort&&info.pGuard)b.requests[name]={until:now+7,cost:info.pGuard}
 else delete b.requests[name]
 if(!info.until&&road&&info.pRoad&&b.orderAt!==now){
  const tile=info.pSwamp[info.pRoad.id]
  const r=tile&&Game.rooms[tile.room]
  if(r&&r.createConstructionSite(tile.x,tile.y,STRUCTURE_ROAD)===OK){
   b.orderAt=now;b.roadSites++
   b.lastRoad={at:now,room:r.name,x:tile.x,y:tile.y,name}
   tile.skip=now+300
  }
 }
 stats(n)
}
// A full miner that would otherwise idle can build the nearby contract.
// Never interrupt a handoff or steal the carrier's movement intent.
function pave(c){
 if(c.store.getFreeCapacity(RESOURCE_ENERGY)||!c.store[RESOURCE_ENERGY])return false
 const site=c.room.find(FIND_MY_CONSTRUCTION_SITES).find(t=>t.structureType===STRUCTURE_ROAD&&c.pos.inRangeTo(t,3))
 return !!site&&c.build(site)===OK
}
module.exports={quote,enact,stats,purchased,pave}

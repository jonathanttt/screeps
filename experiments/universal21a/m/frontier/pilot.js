'use strict'
const {home,lines,mode,end,capital,reserve}=require('config')
const {allocate,offers,cost,body}=require('allocate')
const pos=(a,k)=>new RoomPosition(...a,k)
function distance(p){
 const result=PathFinder.search(Game.rooms[home].storage.pos,{pos:p,range:1},{maxRooms:7,maxOps:12000,plainCost:1,swampCost:4})
 return result.incomplete?Infinity:result.path.length
}
function init(){
 if(Memory.lines)return
 Memory.lines=lines.map(l=>({...l,distance:distance(pos(l.dock,l.key)),ctrlDistance:distance(pos(l.ctrl,l.key)),booked:0}))
 Memory.queue=[]
 Memory.spent=0
}
function review(){
 const s=Object.values(Game.spawns)[0]
 if(s.spawning)return
 const cash=capital+Game.rooms[home].storage.store.energy-Memory.spent-reserve
 if(!Memory.queue.length&&(!Memory.retry||Game.time>=Memory.retry)){
  const all=[]
  for(const l of Memory.lines){
   const k=l.key,r=Game.rooms[k],units=Object.values(Game.creeps).filter(c=>c.name.split('_')[1]===k)
   if(mode==='home'&&!l.active)continue
   if(mode==='one'&&Memory.selected&&Memory.selected!==k&&!l.active)continue
   if(r){
    const b=pos(l.dock,k).lookFor(LOOK_STRUCTURES).find(o=>o.structureType===STRUCTURE_CONTAINER)
    l.stock=b?b.store.energy:0
    l.lastSeen=Game.time
    const hostiles=r.find(FIND_HOSTILE_CREEPS)
    l.armed=hostiles.some(o=>o.getActiveBodyparts(ATTACK)||o.getActiveBodyparts(RANGED_ATTACK))
    l.renew=hostiles.reduce((v,o)=>v+o.getActiveBodyparts(CLAIM),0)
    l.remaining=r.controller.reservation?.ticksToEnd||0
    l.blocked=!!r.controller.owner
   }
   l.carts=units.filter(c=>c.name.startsWith('cart_')).length
   l.mining=units.some(c=>c.name.startsWith('mine_'))
   if(l.active&&!l.mining)l.rate=0
   if(!l.active&&l.booked&&!r&&!l.carts){
    l.armed=true
    l.stock=0
    l.remaining+=Math.max(0,l.renew-1)*(Game.time-(l.lastSeen||1))
    l.lastSeen=Game.time
   }
   if(!l.active&&l.life!==undefined){
    l.expiry=l.expiry||l.life
    l.life=Math.max(0,l.expiry-Game.time)
    if(!l.life)l.rate=0
   }
   if(l.active)l.life=Math.max(0,1138-Game.time)
   if(l.mining&&!l.active)l.rate=5
   if(l.booked>=2)continue
   if(l.booked&&!l.active&&(mode!=='reinvest'||l.mining||l.invested))continue
   if(l.booked&&!l.active&&Game.time-l.start<l.distance+45)continue
   const candidates=offers(l,Game.time,end)
   all.push(...candidates.filter(a=>!l.booked||l.active||a.kind==='contest'||a.kind==='mine'))
  }
  const available=Math.min(end-Game.time,230)
  const plans=mode==='one'?all.filter(a=>a.net>0&&a.cost<=cash&&a.ticks<=available).sort((a,b)=>b.net-a.net).slice(0,1):allocate(all,cash,available).plans
  if(!plans.length)Memory.retry=Game.time+15
  for(const option of plans){
   const line=Memory.lines.find(l=>l.key===option.key)
   if(!line.active)Memory.selected=line.key
   line.booked++
   line.start=Game.time
   if(option.roles.includes('mine'))line.invested=true
   console.log('DECISION '+JSON.stringify([Game.time,line.key,option.kind,option.net,option.cost,cash,option.roles]))
   for(const role of option.roles)Memory.queue.push([line.key,role])
  }
 }
 if(Memory.queue.length){
  const [k,role]=Memory.queue[0]
  if(cost(role)<=cash&&s.spawnCreep(body(role),role+'_'+k+'_'+Game.time)===OK){
   Memory.spent+=cost(role);Memory.queue.shift()
  }
 }
}
function move(c,p,range=1){return c.moveTo(p,{range,reusePath:9,maxRooms:7,plainCost:2,swampCost:10})}
function act(c){
 const [role,k]=c.name.split('_')
 const l=Memory.lines.find(x=>x.key===k)
 const dock=pos(l.dock,k),ctrl=pos(l.ctrl,k),r=Game.rooms[k]
 if(role==='cart'&&c.store.energy&&(c.memory.full||!c.store.getFreeCapacity()||c.ticksToLive<l.distance+15)){
  c.memory.full=true
  const bank=Game.rooms[home].storage
  if(c.transfer(bank,RESOURCE_ENERGY)===ERR_NOT_IN_RANGE)move(c,bank.pos)
  return
 }
 if(role==='cart')c.memory.full=false
 const anchor=role==='cut'||role==='claim'?ctrl:dock
 if(c.room.name!==k){move(c,anchor);return}
 if(role==='claim'){
  if(!c.pos.inRangeTo(ctrl,1))return move(c,ctrl)
  if(r.controller.reservation&&r.controller.reservation.username!==c.owner.username)c.attackController(r.controller)
  else c.reserveController(r.controller)
  return
 }
 if(role==='cut'||role==='guard'){
  const enemy=c.pos.findClosestByRange(r.find(FIND_HOSTILE_CREEPS).filter(e=>role==='cut'?e.body.some(p=>p.type===CLAIM):e.getActiveBodyparts(ATTACK)||e.getActiveBodyparts(RANGED_ATTACK)))
  if(!enemy){if(!c.pos.inRangeTo(anchor,2))move(c,anchor,2);return}
  if(c.rangedAttack(enemy)===ERR_NOT_IN_RANGE)move(c,enemy.pos,2)
  return
 }
 const box=dock.lookFor(LOOK_STRUCTURES).find(o=>o.structureType===STRUCTURE_CONTAINER)
 if(role==='mine'){
  if(!c.pos.isEqualTo(dock))return move(c,dock,0)
  if(c.store.energy){
   if(box)c.transfer(box,RESOURCE_ENERGY)
   else c.drop(RESOURCE_ENERGY)
  }
  if(c.store.getFreeCapacity())c.harvest(c.pos.findClosestByRange(FIND_SOURCES))
  return
 }
 if(c.pos.isEqualTo(dock))return c.move(TOP)
 if(!c.pos.inRangeTo(dock,1))return move(c,dock)
 const drop=dock.lookFor(LOOK_RESOURCES).find(o=>o.resourceType===RESOURCE_ENERGY)
 if(box?.store.energy)c.withdraw(box,RESOURCE_ENERGY)
 else if(drop)c.pickup(drop)
 else if(c.store.energy>=100)c.memory.full=true
}
module.exports.loop=function(){
 init();review()
 for(const c of Object.values(Game.creeps))if(!c.spawning)act(c)
}

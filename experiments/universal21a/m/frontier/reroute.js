
// Keep the launch plan. Use only the hauler's current vision to look for overflow.
const assignedTask=act
act=function(c){
 const [role,key]=c.name.split('_')
 const line=Memory.lines.find(o=>o.key===key)
 if(role!=='cart'||line.active||c.room.name!==key||c.memory.full||!c.store.getFreeCapacity())return assignedTask(c)
 const dock=pos(line.dock,key)
 const primary=dock.lookFor(LOOK_STRUCTURES).find(o=>o.structureType===STRUCTURE_CONTAINER)
 const ownMiner=Object.values(Game.creeps).some(m=>m.name.startsWith('mine_'+key)&&m.pos.isEqualTo(dock))
 if(primary?.store.energy||ownMiner)return assignedTask(c)
 const guards=c.room.find(FIND_HOSTILE_CREEPS).filter(e=>e.getActiveBodyparts(ATTACK)||e.getActiveBodyparts(RANGED_ATTACK))
 const boxes=c.room.find(FIND_STRUCTURES).filter(b=>b.structureType===STRUCTURE_CONTAINER&&b.store.energy>=100)
 const maxLoad=c.store.getFreeCapacity()
 const rate=b=>Math.min(b.store.energy,maxLoad)/(1+c.pos.getRangeTo(b)+b.pos.getRangeTo(dock)+line.distance)
 const available=boxes.filter(b=>{
  const travel=c.pos.getRangeTo(b)+line.distance+b.pos.getRangeTo(dock)+5
  return Math.min(end-Game.time,c.ticksToLive)>travel&&!guards.some(e=>e.pos.inRangeTo(b,5))
 })
 const next=available.sort((a,b)=>rate(b)-rate(a))[0]
 if(!next)return assignedTask(c)
 if(c.withdraw(next,RESOURCE_ENERGY)===ERR_NOT_IN_RANGE)move(c,next.pos)
 else c.memory.full=true
}

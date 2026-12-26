module.exports=c=>{
 const b=c.pos.lookFor(LOOK_STRUCTURES).find(s=>s.structureType===STRUCTURE_CONTAINER)
 if(c.store.energy)c.transfer(b,RESOURCE_ENERGY)
 if(c.store.getFreeCapacity())c.harvest(c.pos.findClosestByRange(FIND_SOURCES))
}

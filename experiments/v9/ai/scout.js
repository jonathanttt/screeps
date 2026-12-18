// A MOVE-only observer. The other room is known only through normal vision.
const P=require('plan')
const find=()=>Object.values(Game.creeps).find(c=>c.memory.scout)
function waiting(intel) {
  return intel && intel.blocked && (intel.owner || Game.time<intel.expires)
}
exports.needed=crew=>!waiting(Memory.intel) && !find() &&
  crew.some(c=>c.memory.role==='c' && !c.spawning)
exports.observe=function(sp) {
  const room=Game.rooms[P.rooms[1]], ctrl=room && room.controller
  if(ctrl){
    const me=sp.owner.username
    const owner=ctrl.owner?.username||null,reservation=ctrl.reservation?.username||null
    const prior=Memory.intel
    const blocked=!!((owner && owner!==me) || (reservation && reservation!==me))
    const since=prior && prior.blocked===blocked ? prior.since : Game.time
    Memory.intel={tick:prior?.tick||Game.time,seen:Game.time,room:room.name,owner,reservation,
      expires:ctrl.reservation?Game.time+ctrl.reservation.ticksToEnd:0,blocked,since}
  }
  const c=find(),intel=Memory.intel
  if(!c || c.spawning)return intel
  const returning=waiting(intel),j=returning?0:1
  const transit=require('transit')
  const field=P.costs[2]<=P.costs[3]?2:3
  const dest=new RoomPosition(...P.controllers[j],P.rooms[j])
  transit.go(c,dest,returning?6:7,field)
  return intel
}

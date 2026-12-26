// Each player pays 50 energy for one scout. No host-side intelligence.
const P=require('plan')
const getScout=()=>Object.values(Game.creeps).find(c=>c.memory.scout)
exports.needed=crew=>!Memory.intel && !getScout() && crew.some(c=>c.memory.role==='c' && !c.spawning)
exports.run=function() {
  const c=getScout()
  if (!c || c.spawning) return
  const home=c.room.name===P.rooms[0]
  if (!home && !Memory.intel) {
    const ctrl=c.room.controller
    if (ctrl) Memory.intel={tick:Game.time,room:c.room.name,owner:ctrl.owner?.username || null}
  }
  const edge=home ? P.edge : 49-P.edge
  if (c.pos.x===edge) { c.move(edge?LEFT:RIGHT); return }
  const outbound=home && !Memory.intel
  const target=outbound?edge:home?(edge?46:3):edge
  // A returning scout steps clear of the border and parks. No attack intents.
  const destination=new RoomPosition(target,P.gate,c.room.name)
  c.moveTo(destination,{range:home && !outbound?1:0,plainCost:1,swampCost:1,maxRooms:1,reusePath:5})
}

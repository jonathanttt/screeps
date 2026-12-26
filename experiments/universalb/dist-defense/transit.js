const edge = (x, y) => x === 0 || x === 49 || y === 0 || y === 49
function stepInside(c) {
  const { x, y } = c.pos
  if (!edge(x, y)) return false
  const dx = x === 0 ? 1 : x === 49 ? -1 : 0,
    dy = y === 0 ? 1 : y === 49 ? -1 : 0
  const room = c.room.name,
    terrain = Game.map.getRoomTerrain(room)
  for (const d of [0, 1, -1]) {
    const nx = x + dx + (dy ? d : 0),
      ny = y + dy + (dx ? d : 0)
    if (
      !edge(nx, ny) &&
      !(terrain.get(nx, ny) & TERRAIN_MASK_WALL) &&
      !c.room.lookForAt(LOOK_CREEPS, nx, ny).length
    ) {
      c.move(c.pos.getDirectionTo(nx, ny))
      return true
    }
  }
  c.move(c.pos.getDirectionTo(x + dx, y + dy))
  return true
}
function go(c, dest, range = 0, field = 2) {
  if (c.fatigue || stepInside(c)) return
  let target = dest.pos || dest
  if (target.roomName !== c.room.name) return
  if (c.pos.inRangeTo(target, range)) return
  const light = c.memory.scout || (c.memory.role === 'c' && !c.store[RESOURCE_ENERGY])
  return c.moveTo(target, { range, maxRooms: 1, reusePath: 4, plainCost: 2, swampCost: light ? 2 : 10 })
}
module.exports = { go }

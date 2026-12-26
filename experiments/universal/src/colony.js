'use strict'
const prefix = 'v13e-'
function crew() {
  return Object.values(Game.creeps).filter(
    (c) => c.name.startsWith(prefix) && c.my && c.memory.v13e === true,
  )
}
function begin() {
  if (!Memory.v13e) Memory.v13e = { since: Game.time }
  if (!Number.isFinite(Memory.v13e.since)) Memory.v13e.since = Game.time
  if (Game.time % 53 === 0 && Memory.creeps) {
    for (const name in Memory.creeps)
      if (
        name.startsWith(prefix) &&
        !Game.creeps[name] &&
        Memory.creeps[name] &&
        Memory.creeps[name].v13e === true
      )
        delete Memory.creeps[name]
  }
}
function spawn(sp, body, name, options) {
  const memory = options.memory
  memory.v13e = true
  const result = sp.spawnCreep(body, prefix + name, { memory })
  if (result === OK) Memory.v13e.lastSpawn = Game.time
  return result
}
module.exports = { begin, crew, spawn }

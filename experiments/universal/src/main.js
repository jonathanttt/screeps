'use strict'
// Only this entry point is bound to a deployment. Rebuild for a different colony.
const HOME = '__HOME__'
const SHARD = '__SHARD__'
const VERSION = '__VERSION__'

module.exports.loop = function () {
  if (!Game.shard || Game.shard.name !== SHARD) return
  const room = Game.rooms[HOME]
  if (!room || !room.controller || !room.controller.my) return
  const spawn = Object.values(Game.spawns)
    .filter((s) => s.my && s.room.name === HOME)
    .sort((a, b) => a.name.localeCompare(b.name))[0]
  if (!spawn) return
  const before = Memory.v13eStatus || {}
  const status = (Memory.v13eStatus = {
    version: VERSION,
    room: HOME,
    start: before.version === VERSION ? before.start : Game.time,
    tick: Game.time,
    rcl: room.controller.level,
    progress: room.controller.progress,
    energy: room.energyAvailable,
    capacity: room.energyCapacityAvailable,
    ok: false,
  })
  if (Memory.v13ePause === true) {
    status.paused = true
    return
  }
  try {
    const colony = require('colony')
    colony.begin()
    const plan = require('planner').get(spawn)
    if (!plan.coords[0].length || !plan.routes[4].length) throw Error('No reachable mine or controller')
    const crew = colony.crew()
    const home = crew.filter((c) => !c.memory.remote && c.room.name === HOME)
    status.paths = {
      sources: plan.coords[0],
      posts: plan.posts,
      costs: plan.costs,
      controller: plan.steps[4],
      scaleAt: plan.steps[4] > 25 ? 650 : 700,
    }
    require('adaptive').loop(spawn, plan, home)
    // Resolve home intents before offering spare spawn capacity to the frontier.
    require('remote').run(spawn, plan, crew)
    status.remote = Memory.v13e.remoteStatus
    const roles = (status.roles = {})
    for (const c of home)
      if (!c.spawning) {
        const role = c.memory.role
        roles[role] = (roles[role] || 0) + 1
      }
    status.spawning = spawn.spawning ? spawn.spawning.name : null
    status.cpu = Math.round(Game.cpu.getUsed() * 100) / 100
    status.ok = true
    if (
      status.start === Game.time ||
      before.rcl !== status.rcl ||
      (before.remote?.phase !== status.remote?.phase && Game.time % 10 === 0) ||
      !before.ok ||
      (roles.u && !before.roles?.u)
    ) {
      console.log(
        '[V13 ' +
          HOME +
          '] ' +
          VERSION +
          ' T' +
          Game.time +
          ' RCL ' +
          status.rcl +
          ' home ' +
          JSON.stringify(roles) +
          ' remote ' +
          (status.remote?.phase || 'idle'),
      )
    }
  } catch (e) {
    status.error = String(e.stack || e).slice(0, 500)
    if (before.error !== status.error || Game.time % 50 === 0)
      console.log('[V13 ' + HOME + ' ERROR] ' + status.error)
  }
}

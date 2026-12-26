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
    // Defend even while the economic planner is recovering.
    const defense = require('defense').run(room, before.tick === Game.time - 1 ? before.defense : null)
    status.defense = defense.status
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
    const war = status.wartime = require('wartime').run(spawn, plan, crew, defense)
    const d = status.decision = require('director').run(spawn, plan, crew, defense, war, before)
    // A retreat owns movement and emergency refilling. Do not overwrite its
    // intents with a normal pickup, construction job or remote assignment.
    if (!war.pause) require('adaptive').loop(spawn, plan, home, defense, war)
    if (war.pause || war.blockRemote || war.restart) {
      const prev = Memory.v13e.remoteStatus
      status.remote = { phase: 'hold', target: prev?.target, delivered: prev?.delivered || 0 }
    } else {
      require('remote').run(spawn, plan, crew.filter(c => !c.memory.evacHome))
      status.remote = Memory.v13e.remoteStatus
    }
    status.tasks = require('agenda').reconcile(spawn, crew, status, d)
    // Consecutive observations only. A dry snapshot by itself does not
    // establish a missed upgrade. Keep a bounded set of deployment counters.
    const continuous = before.ok && before.version === VERSION && before.tick === Game.time - 1
    const watch = (status.watch = continuous && before.watch || {
      since: Game.time, ticks: 0, stalls: 0, streak: 0, longest: 0,
      overlap: 0, overlapStalls: 0, protected: 0,
      startDelivered: status.remote?.delivered || 0,
    })
    if (continuous) {
      const s = status.supply
      const overlap = home.some(c => c.spawning && home.some(a =>
        !a.spawning && a.memory.role === c.memory.role && a.ticksToLive <= 145))
      const stalled = !!s?.present && s.present === s.dry &&
        before.rcl === status.rcl && before.progress === status.progress
      watch.ticks++
      watch.stalls += Number(stalled)
      watch.streak = stalled ? watch.streak + 1 : 0
      watch.longest = Math.max(watch.streak, watch.longest)
      watch.overlap += Number(overlap)
      watch.overlapStalls += Number(overlap && stalled)
      watch.protected += Number(!!s?.protected)
    }
    watch.inbound = (status.remote?.delivered || 0) - watch.startDelivered
    const lines = Memory.v13e.fleet16?.lines
    if (lines) status.fleet = Object.values(lines).map(f => ({
      base:f.base, goal:f.goal, pile:f.pile, waiting:f.waiting, reason:f.last?.reason,
    }))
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
        '[V21.A ' +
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
      console.log('[V21.A ' + HOME + ' ERROR] ' + status.error)
  }
}

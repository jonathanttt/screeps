'use strict'

// Keep one adjacent mining operation. Every production order is subordinate
// to the home roster. No object references are persisted between ticks.
const E = RESOURCE_ENERGY
const FRESH = 100
const REVIEW = 500
const isEdge = (p) => !p.x || !p.y || p.x === 49 || p.y === 49
const xy = (p) => [p.x, p.y]
const pos = (room, pair) => new RoomPosition(pair[0], pair[1], room)
const by = (f) => (a, b) => f(a) - f(b)
const obstacle = (o) =>
  OBSTACLE_OBJECT_TYPES.includes(o.structureType) ||
  o.structureType === STRUCTURE_PORTAL ||
  (o.structureType === STRUCTURE_RAMPART && !o.my && !o.isPublic)

function ordinary(name) {
  const digits = /^[WE](\d+)[NS](\d+)$/.exec(name)
  if (!digits) return false
  const x = Number(digits[1]) % 10,
    y = Number(digits[2]) % 10
  return !!x && !!y && !(x >= 4 && x <= 6 && y >= 4 && y <= 6)
}

function danger(room, owner) {
  const ctrl = room.controller
  if (!ctrl) return 'no-controller'
  if (ctrl.owner || ctrl.my) return 'owned'
  if (ctrl.reservation && ctrl.reservation.username !== owner) return 'reserved'
  if (
    room.find(FIND_HOSTILE_CREEPS).length ||
    room.find(FIND_HOSTILE_POWER_CREEPS).length ||
    room.find(FIND_HOSTILE_STRUCTURES).length ||
    room.find(FIND_HOSTILE_CONSTRUCTION_SITES).length
  )
    return 'occupied'
}

function survey(sp, room, info) {
  const name = room.name,
    masks = {}
  for (const area of [sp.room, room]) {
    const mask = (masks[area.name] = new PathFinder.CostMatrix())
    for (const o of area.find(FIND_STRUCTURES)) {
      if (o.structureType === STRUCTURE_ROAD) mask.set(o.pos.x, o.pos.y, 1)
      if (obstacle(o)) mask.set(o.pos.x, o.pos.y, 255)
    }
    for (const o of area.find(FIND_SOURCES).concat(area.controller)) mask.set(o.pos.x, o.pos.y, 255)
  }
  const route = (obj) => {
    const r = PathFinder.search(
      sp.pos,
      { pos: obj.pos, range: 1 },
      {
        maxRooms: 2,
        maxOps: 4500,
        plainCost: 1,
        swampCost: 5,
        roomCallback: (n) => masks[n] || false,
      },
    )
    const end = r.path[r.path.length - 1]
    const i = r.path.findIndex((p) => p.roomName === name)
    if (r.incomplete || !end || end.roomName !== name || i < 1 || isEdge(end)) return null
    return {
      x: obj.pos.x,
      y: obj.pos.y,
      id: obj.id,
      cost: r.cost,
      steps: r.path.length,
      gate: xy(r.path[i - 1]),
      back: xy(r.path[i]),
      post: xy(end),
    }
  }
  info.checked = Game.time
  info.source =
    room
      .find(FIND_SOURCES)
      .map(route)
      .filter(Boolean)
      .sort(by((s) => s.cost + s.steps))[0] || null
  info.ctrl = route(room.controller)
  if (!info.source) return 'no-path'
  // Loaded vehicles suffer swamp fatigue. Avoid distant routes whose haulage
  // investment would consume most of an unreserved source's output.
  if (info.source.cost > 76) return 'too-far'
}

function inspect(sp, names, state) {
  for (const name of names) {
    const room = Game.rooms[name],
      info = state.rooms[name] || (state.rooms[name] = {})
    if (!room) continue
    info.seen = Game.time
    const stop = danger(room, sp.owner.username)
    if (stop) {
      info.blocked = stop
      info.retry = Game.time + REVIEW
      info.reserved = 0
      continue
    }
    if (info.retry > Game.time) continue
    if (!info.checked || info.blocked || Game.time - info.checked > REVIEW) {
      info.blocked = survey(sp, room, info)
      if (info.blocked) info.retry = Game.time + REVIEW
    }
    info.reserved = room.controller.reservation?.ticksToEnd || 0
  }
}

// Route entirely within the current room to a verified gate, never through
// an intermediate room. Step off the arrival edge or the engine sends us back.
function walk(c, p, range = 1, exit = false) {
  if (c.fatigue || c.room.name !== p.roomName || c.pos.inRangeTo(p, range)) return
  const key = c.pos.x + c.pos.y * 50
  const stuck = c.memory.lastSquare === key && c.memory.walked === Game.time - 1
  c.memory.stuck = stuck ? (c.memory.stuck || 0) + 1 : 0
  if (stuck) delete c.memory._move
  c.memory.lastSquare = key
  c.memory.walked = Game.time
  return c.moveTo(p, {
    range,
    maxRooms: 1,
    maxOps: 2400,
    reusePath: 15,
    costCallback: (n, m) => {
      const gate = exit && m.get(p.x, p.y) !== 255
      for (let i = 0; i < 50; i++) {
        m.set(i, 0, 255)
        m.set(i, 49, 255)
        m.set(0, i, 255)
        m.set(49, i, 255)
      }
      if (gate) m.set(p.x, p.y, 1)
      return m
    },
  })
}

function cross(c, to, hint) {
  // When retreating at the entry edge, staying put triggers the return
  // transfer in the engine. Moving inward would prolong exposure.
  if (c.room.name === to || isEdge(c.pos)) return
  const exits = Game.map.describeExits(c.room.name)
  const side = Object.keys(exits || {}).find((k) => exits[k] === to)
  if (!side) return false
  let g = hint && pos(c.room.name, hint)
  if (!g) {
    const cache = c.memory.gate
    if (cache && cache.to === to && cache.from === c.room.name) g = pos(c.room.name, cache.p)
    else {
      // Terrain exits can be covered by constructed walls on novice borders.
      const walls = new Set(
        c.room
          .find(FIND_STRUCTURES)
          .filter(obstacle)
          .map((o) => o.pos.x + o.pos.y * 50),
      )
      const options = c.room
        .find(Number(side))
        .filter((p) => ((p.x > 0 && p.x < 49) || (p.y > 0 && p.y < 49)) && !walls.has(p.x + p.y * 50))
      g = c.pos.findClosestByPath(options, { maxRooms: 1, ignoreCreeps: true, algorithm: 'dijkstra' })
      if (!g) return false
      c.memory.gate = { from: c.room.name, to, p: xy(g) }
    }
  }
  walk(c, g, 0, true)
  if (!hint && c.memory.stuck >= 8) {
    delete c.memory.gate
    c.memory.stuck = 0
    return false
  }
}

function homeward(c, sp, route) {
  if (c.room.name !== sp.room.name) cross(c, sp.room.name, route?.back)
  else if (isEdge(c.pos)) walk(c, sp.pos, 1)
  else if (c.pos.inRangeTo(sp, 1)) walk(c, sp.room.controller.pos, 3)
}

function unload(c, sp, locals) {
  const available = (t) => t.store.getFreeCapacity(E) > 0
  const ext = sp.room
    .find(FIND_MY_STRUCTURES)
    .filter((s) => s.structureType === STRUCTURE_EXTENSION && available(s))
  const workers = locals.filter((w) => w.memory.role === 'u' && available(w))
  const recipient = available(sp)
    ? sp
    : ext.sort(by((t) => c.pos.getRangeTo(t)))[0] || workers.sort(by((w) => w.store[E]))[0]
  if (!recipient) {
    walk(c, sp.room.controller.pos, 3)
    return
  }
  if (!c.pos.isNearTo(recipient)) return walk(c, recipient.pos)
  if (c.transfer(recipient, E) === OK) c.memory.arrived = c.store[E]
}

function work(c, sp, team, locals, info, state) {
  const m = c.memory,
    source = info.source
  const dest = m.target
  if (m.role === 'rc') {
    if (!c.store[E]) m.returning = false
    if (
      c.store[E] &&
      (!c.store.getFreeCapacity(E) ||
        c.ticksToLive < source.cost + 10 ||
        !team.some((t) => t.memory.role === 'rm'))
    )
      m.returning = true
    if (m.returning) {
      if (c.room.name === sp.room.name) unload(c, sp, locals)
      else cross(c, sp.room.name, source.back)
      return
    }
  }
  const route = m.role === 'rv' ? info.ctrl : source
  if (!route) return homeward(c, sp)
  if (c.room.name !== dest) return cross(c, dest, route.gate)
  if (m.role === 'rv') {
    const ctrl = c.room.controller
    if (!c.pos.isNearTo(ctrl)) walk(c, ctrl.pos)
    else if (c.reserveController(ctrl) === ERR_ACCESS_DENIED) state.denied = true
    return
  }
  const src = Game.getObjectById(source.id)
  if (!src) return homeward(c, sp, source)
  const post = pos(dest, source.post)
  if (m.role === 'rm') {
    if (!c.pos.isEqualTo(post)) return walk(c, post, 0)
    const truck = team
      .filter(
        (t) =>
          t.memory.role === 'rc' &&
          !t.memory.returning &&
          t.pos.isNearTo(c) &&
          t.store.getFreeCapacity(E),
      )
      .sort(by((t) => -t.store[E]))[0]
    if (truck && c.store[E]) c.transfer(truck, E)
    if (src.energy) c.harvest(src)
  } else if (m.role === 'rc') {
    if (c.pos.isEqualTo(post)) return cross(c, sp.room.name, source.back)
    const pile = c.room
      .find(FIND_DROPPED_RESOURCES)
      .find((d) => d.resourceType === E && d.pos.isEqualTo(post))
    if (!c.pos.isNearTo(post)) walk(c, post)
    else if (pile) c.pickup(pile)
    else if ((!src.energy && c.store[E]) || c.store.getFreeCapacity(E) <= 6) m.returning = true
  }
}

function demand(sp, team, info, state) {
  const cap = sp.room.energyCapacityAvailable,
    s = info.source
  if (cap < 450 || sp.room.controller.level < 2) return
  const miner = team.find((c) => c.memory.role === 'rm')
  if (!miner) {
    const work = cap >= 650 ? 5 : cap >= 550 ? 4 : 3
    return ['rm', [...Array(work).fill(WORK), CARRY, MOVE, MOVE]]
  }
  const trucks = team.filter((c) => c.memory.role === 'rc')
  const carry = trucks.reduce((n, c) => n + c.getActiveBodyparts(CARRY) * CARRY_CAPACITY, 0)
  const cycle = s.steps + s.cost + 6
  const extraction = Math.min(10, miner.getActiveBodyparts(WORK) * HARVEST_POWER)
  const rate = Math.min(carry / cycle, extraction)
  const available = info.ctrl && !state.denied && cap >= 650 && sp.room.controller.level >= 3
  // One CLAIM part spends its 600 tick lifetime sustaining a reservation.
  // Count only throughput above the neutral regeneration rate, and discount
  // a regeneration cycle before the first larger refill.
  const benefit = available ? (rate - 5) * Math.max(0, 600 - info.ctrl.cost - 300) : 0
  if (
    benefit > 650 &&
    info.delivered >= 100 &&
    info.reserved < 100 &&
    !team.some((c) => c.memory.role === 'rv')
  )
    return ['rv', [CLAIM, MOVE]]
  const pairs = Math.min(6, Math.floor(cap / 100))
  const desired = available && extraction >= 8 ? extraction : 5
  if (
    carry < cycle * desired &&
    trucks.length < 4 &&
    (!trucks.length || info.delivered > 0 || trucks[0].ticksToLive < 1300)
  )
    return ['rc', [...Array(pairs).fill(CARRY), ...Array(pairs).fill(MOVE)]]
}

function run(sp, P, crew) {
  const v = Memory.v13e,
    home = sp.room.name,
    now = Game.time
  if (!v.outposts || v.outposts.home !== home) v.outposts = { home, rooms: {}, delivered: 0 }
  const state = v.outposts
  const units = crew.filter((c) => c.memory.remote && c.memory.v13e && c.my)
  const locals = crew.filter((c) => !c.memory.remote && c.room.name === home && !c.spawning)
  const healthy = (r) => locals.filter((c) => c.memory.role === r && c.ticksToLive > 145).length
  const ready = healthy('m') >= Math.min(2, P.coords[0].length) && healthy('c') >= 2 && healthy('u') >= 1
  const roles = {}
  const status = (v.remoteStatus = {
    tick: now,
    phase: 'home',
    target: null,
    seen: 0,
    blocked: [],
    roles,
    delivered: state.delivered,
    reserved: 0,
    spawned: null,
  })
  if (!ready && !units.length) return
  const exits = Game.map.describeExits(home) || {}
  const names = Object.values(exits).filter(ordinary)
  // Exits with a novice border, quarantine or temporarily locked map region
  // are never crossed. The local simulator may omit the status data entirely.
  if (Game.map.getRoomStatus) {
    try {
      const region = Game.map.getRoomStatus(home)?.status
      for (let i = names.length - 1; i >= 0; i--) {
        const status = Game.map.getRoomStatus(names[i])?.status
        if (status === 'closed' || status !== region) names.splice(i, 1)
      }
    } catch (e) {
      if (e.message !== 'No runtime status data') throw e
    }
  }
  inspect(sp, names, state)
  const rooms = state.rooms
  for (const name of names) {
    if (rooms[name].seen) status.seen++
    if (rooms[name].blocked) status.blocked.push(name)
  }
  // Allow a dispatched 5-WORK miner to finish crossing slow terrain. A
  // fresher hostile observation always cancels its mission immediately.
  const fresh = (n) =>
    names.includes(n) && !rooms[n].blocked && rooms[n].source && now - rooms[n].seen <= FRESH
  const committed = (n) => units.some((c) => c.memory.role === 'rm' && c.memory.target === n)
  const keep = (n) =>
    names.includes(n) &&
    !rooms[n].blocked &&
    rooms[n].source &&
    committed(n) &&
    now - rooms[n].seen <= Math.max(FRESH, 45 + 3 * rooms[n].source.cost)
  const rank = (n) => rooms[n].source.cost + rooms[n].source.steps
  if (!keep(state.target)) state.target = names.filter(fresh).sort(by(rank))[0] || null
  const target = (status.target = state.target)
  const info = rooms[target]
  const team = units.filter(
    (c) => c.memory.target === target && !c.spawning && c.memory.role !== 'scout',
  )
  const scout = units.find((c) => c.memory.role === 'scout')
  const explore = names
    .filter((n) => {
      const i = rooms[n]
      return !(i.retry > now) && (!i.seen || now - i.seen > (target ? REVIEW : FRESH))
    })
    .sort(by((n) => rooms[n].seen || 0))[0]
  status.phase = target ? 'mining' : explore ? 'survey' : 'wait'
  status.reserved = info?.reserved || 0
  for (const c of units) {
    const m = c.memory
    if (c.spawning) continue
    roles[m.role] = (roles[m.role] || 0) + 1
    if (m.arrived !== undefined) {
      const delta = Math.max(0, m.arrived - c.store[E])
      const old = rooms[m.target]
      if (old) old.delivered = (old.delivered || 0) + delta
      state.delivered += delta
      delete m.arrived
    }
    if (m.role === 'scout') {
      if (c.room.name !== home) homeward(c, sp)
      else if (explore && ready && !isEdge(c.pos)) {
        m.target = explore
        if (cross(c, explore) === false) {
          rooms[explore].blocked = 'no-exit'
          rooms[explore].retry = now + REVIEW
        }
      } else homeward(c, sp)
    } else if (!target || m.target !== target) {
      if (c.room.name === home && c.store[E]) unload(c, sp, locals)
      else homeward(c, sp)
    } else work(c, sp, team, locals, info, state)
  }
  status.delivered = state.delivered
  if (
    !ready ||
    sp.spawning ||
    v.lastSpawn === now ||
    v.infra?.paid === now ||
    sp.room.energyAvailable < sp.room.energyCapacityAvailable ||
    Object.values(Game.creeps).some((c) => c.spawning && !c.id && c.room.name === home)
  )
    return
  let order
  if (target && Game.rooms[target]) order = demand(sp, team, info, state)
  // A scout may have just reported a room, and left before production was
  // affordable. Retain fresh intel to send a first worker there.
  if (target && !order && !team.length) order = demand(sp, team, info, state)
  if (!order && !scout && explore) order = ['scout', [MOVE]]
  if (!order) return
  const [role, body] = order
  const memory = { role, remote: true, v13e: true, home, target: role === 'scout' ? explore : target }
  if (sp.spawnCreep(body, 'v13e-' + role + '-' + now, { memory }) === OK) {
    status.spawned = role
    v.lastSpawn = now
  }
}

module.exports = { run }

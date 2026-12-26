'use strict'

// Keep one remote mining operation. Every production order is subordinate
// to the home roster. No object references are persisted between ticks.
const E = RESOURCE_ENERGY
// Unit tests load this source with Node, deployed builds resolve named modules.
const territory = typeof require.resolve === 'function' ?
  require(require.resolve('./territory')) : require('territory')
const expansion = typeof require.resolve === 'function' ?
  require(require.resolve('./expansion')) : require('expansion')
const sustain = typeof require.resolve === 'function' ?
  require(require.resolve('./sustain')) : require('sustain')
const { FRESH, REVIEW } = territory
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

function survey(sp, room, info) {
  const name = room.name,
    masks = {}
  for (const areaName of info.path || [sp.room.name, room.name]) {
    const area = Game.rooms[areaName]
    const mask = (masks[areaName] = new PathFinder.CostMatrix())
    if (!area) continue
    for (const o of area.find(FIND_STRUCTURES)) {
      if (o.structureType === STRUCTURE_ROAD) mask.set(o.pos.x, o.pos.y, 1)
      if (obstacle(o)) mask.set(o.pos.x, o.pos.y, 255)
    }
    for (const o of area.find(FIND_SOURCES).concat(area.controller || [])) mask.set(o.pos.x, o.pos.y, 255)
  }
  const route = (obj) => {
    const r = PathFinder.search(
      sp.pos,
      { pos: obj.pos, range: 1 },
      {
        maxRooms: info.path?.length || 2,
        maxOps: 16000,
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
  const sources = room.find(FIND_SOURCES).map(route).filter(Boolean)
    .sort(by((s) => s.cost + s.steps))
  info.source = sources[0] || null
  info.spare = sources.find(s => s !== info.source && s.cost <= expansion.sourceReach) || null
  info.ctrl = room.controller ? route(room.controller) : null
  if (!info.source) return 'no-path'
  // Loaded vehicles suffer swamp fatigue. Avoid distant routes whose haulage
  // investment would consume most of an unreserved source's output.
  if (info.source.cost > expansion.sourceReach) return 'too-far'
}

function inspect(sp, names, state) {
  const known = {...Game.rooms}
  for (const [name, cache] of Object.entries(state.transit || {}))
    if (!known[name] && Game.time - cache.seen <= transitAge(state,name))
      known[name] = {__transit:true,safe:cache.safe,reason:cache.reason}
  for (const name of names) {
    const room = Game.rooms[name],
      info = state.rooms[name] || (state.rooms[name] = {})
    const itinerary = expansion.route(sp.room.name, name, known, sp.owner.username)
    if (!itinerary) {
      if (info.path) info.blocked = 'transit-blocked'
      continue
    }
    info.path = itinerary.path
    if (!room) continue
    info.seen = Game.time
    if (expansion.type(name) === 'keeper') {
      info.owner = 'none'
      info.reservation = 'none'
      info.blocked = 'keeper-unverified'
      info.retry = Game.time + 20
      continue
    }
    if (!territory.inspect(room, sp.owner.username, info, Game.time)) continue
    if (!info.checked || info.blocked || Game.time - info.checked > REVIEW) {
      info.blocked = survey(sp, room, info)
      if (info.blocked) info.retry = Game.time + REVIEW
    }
    if (!info.blocked) {
      delete info.retry
      info.value = territory.estimate(info, sp.room.energyCapacityAvailable).net
    }
  }
}

function transitAge(state,name) {
  const target=state.target,info=state.rooms[target]
  return target && info?.path?.includes(name) && info.source ?
    Math.min(600,Math.max(150,3*info.source.cost+45)) : 150
}

function closeEdges(m) {
  for (let i = 0; i < 50; i++) {
    m.set(i, 0, 255)
    m.set(i, 49, 255)
    m.set(0, i, 255)
    m.set(49, i, 255)
  }
}

// Route entirely within the current room to a verified gate, never through
// an intermediate room. Step off the arrival edge or the engine sends us back.
function walk(c, p, range = 1, exit = false, avoid) {
  if (c.fatigue || c.room.name !== p.roomName || c.pos.inRangeTo(p, range)) return
  const key = c.pos.x + c.pos.y * 50
  const stuck = c.memory.lastSquare === key && c.memory.walked === Game.time - 1
  c.memory.stuck = stuck ? (c.memory.stuck || 0) + 1 : 0
  if (stuck) delete c.memory._move
  c.memory.lastSquare = key
  c.memory.walked = Game.time
  return c.moveTo(p, {
    range,
    plainCost: 2,
    swampCost: c.memory.role === 'rc' && !c.store[E] ? 2 : 10,
    maxRooms: 1,
    maxOps: 2400,
    reusePath: 15,
    costCallback: (n, m) => {
      const gate = exit && m.get(p.x, p.y) !== 255
      closeEdges(m)
      if (avoid) m.set(avoid.x, avoid.y, 255)
      if (gate) m.set(p.x, p.y, 1)
      return m
    },
  })
}

function cross(c, to, hint) {
  if (c.room.name === to) return
  const path = Memory.v13e?.outposts?.rooms?.[c.memory.target]?.path
  const at = path?.indexOf(c.room.name)
  const goal = at >= 0 ? (to === path[0] ? path[at - 1] : to === path.at(-1) ? path[at + 1] : to) : to
  if (!goal) return false
  if (goal !== to || path && at > 0 && at < path.length - 1) hint = null
  const exits = Game.map.describeExits(c.room.name)
  const side = Object.keys(exits || {}).find((k) => exits[k] === goal)
  if (!side) return false
  const edgeFor = side == FIND_EXIT_TOP ? c.pos.y === 0 :
    side == FIND_EXIT_RIGHT ? c.pos.x === 49 :
    side == FIND_EXIT_BOTTOM ? c.pos.y === 49 : c.pos.x === 0
  // An arrival edge points back to the previous room. Step inward before
  // heading to a different exit; only wait on the outgoing edge.
  if (isEdge(c.pos) && edgeFor) return
  let g = hint && pos(c.room.name, hint)
  if (!g) {
    const cache = c.memory.gate
    if (cache && cache.to === goal && cache.from === c.room.name) g = pos(c.room.name, cache.p)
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
      c.memory.gate = { from: c.room.name, to: goal, p: xy(g) }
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
  else if (!c.pos.inRangeTo(sp, 1)) walk(c, sp.pos, 1)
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
    : ext.sort(by((t) => c.pos.getRangeTo(t)))[0] ||
      sustain.deposit(sp.room, !workers.length) || workers.sort(by((w) => w.store[E]))[0]
  if (!recipient) {
    walk(c, sp.room.controller.pos, 3)
    return
  }
  if (!c.pos.isNearTo(recipient)) return walk(c, recipient.pos)
  if (c.transfer(recipient, E) === OK) {
    const m = c.memory
    m.arrived = c.store[E]
    if (m.leftAt && m.dockAt && m.returnAt && !m.extra)
      m.trip = m.dockAt - m.leftAt + Game.time - m.returnAt + 6
  }
}

// Sample only the selected source, once per visible, approved room. Never
// persist room objects. The per-tick claims prevent two trucks from spending
// the same pile or choosing the same loading square.
function loading(room, source, status) {
  const mine = pos(room.name, [source.x, source.y])
  const piles = room.find(FIND_DROPPED_RESOURCES)
    .filter((p) => p.resourceType === E && p.pos.isNearTo(mine) && p.amount > 0)
    .sort(by((p) => -p.amount))
    .map((p) => ({ drop: p, left: p.amount }))
  const stats = (status.pickup = {
    ground: piles.reduce((n, p) => n + p.left, 0), ready: 0, plans: 0, attempts: 0,
  })
  return { piles, stats, used: new Set() }
}

const tile = (p) => p.x + 50 * p.y
function pickupSpot(c, post, piles, used) {
  const room = c.room
  const mask = new PathFinder.CostMatrix()
  const block = (p) => mask.set(p.x, p.y, 255)
  for (const o of room.find(FIND_STRUCTURES)) {
    if (o.structureType === STRUCTURE_ROAD) mask.set(o.pos.x, o.pos.y, 1)
    if (obstacle(o)) block(o.pos)
  }
  for (const type of [FIND_SOURCES, FIND_MINERALS, FIND_CREEPS, FIND_POWER_CREEPS])
    for (const o of room.find(type)) if (o !== c) block(o.pos)
  block(room.controller.pos)
  block(post)
  for (const k of used) mask.set(k % 50, Math.floor(k / 50), 255)
  closeEdges(mask)
  const result = PathFinder.search(c.pos, piles.map((p) => ({ pos: p.drop.pos, range: 1 })), {
    maxRooms: 1, maxOps: 1700, plainCost: 2, swampCost: c.store[E] ? 10 : 2,
    roomCallback: (name) => name === room.name ? mask : false,
  })
  const end = result.path[result.path.length - 1]
  if (result.incomplete || !end || end.roomName !== room.name || mask.get(end.x, end.y) === 255) return
  // Leave expensive scraps for a later visit when the miner could instead
  // fill this truck during the additional walk.
  const pile = piles.find((p) => end.isNearTo(p.drop.pos))
  if (!pile || result.path.length > c.pos.getRangeTo(post) + Math.ceil(Math.min(pile.left, c.store.getFreeCapacity(E)) / 10)) return
  return end
}

function collect(c, post, src, loading) {
  const { piles, stats, used } = loading
  const free = c.store.getFreeCapacity(E)
  const m = c.memory
  const near = c.pos.isNearTo(post)
  if (near) stats.ready++
  const take = (spot) => piles.find((p) => p.left > 0 && spot.isNearTo(p.drop.pos))
  const pile = take(c.pos)
  if (pile) {
    delete m.pickup16
    if (c.pickup(pile.drop) === OK) {
      stats.attempts++
      pile.left -= Math.min(free, pile.left)
    }
    return
  }
  // No surplus: stay within transfer range or approach the actual miner.
  if (near && ((!src.energy && c.store[E]) || free <= 6)) {
    m.returning = true
    return
  }
  if (c.fatigue) return
  const cache = m.pickup16
  const valid = cache && cache.id === src.id && cache.until >= Game.time &&
    cache.post === tile(post) && !(cache.spot && m.stuck >= 2 && m.walked === Game.time - 1)
  let spot = valid && cache.spot ? pos(c.room.name, cache.spot) : null
  if (spot && (used.has(tile(spot)) || !take(spot))) spot = null
  if (!spot && (!valid || cache.spot) && c.pos.inRangeTo(src.pos, 8)) {
    // An old pile can lie behind a wall, even two tiles away. Search to
    // pickup range instead of guessing an adjacent square by distance.
    const choices = piles.filter((p) => p.left >= Math.min(free, 30))
    if (choices.length) {
      stats.plans++
      spot = pickupSpot(c, post, choices, used)
      m.pickup16 = { id: src.id, post: tile(post), spot: spot ? xy(spot) : null,
        until: Game.time + (spot ? 35 : 7) }
    }
  }
  if (spot) {
    used.add(tile(spot))
    if (walk(c, spot, 0, false, post) === ERR_NO_PATH) delete m.pickup16
  } else if (!near) walk(c, post)
}

// A reverse flood ranks empty trucks around a wall before the first one
// books a loading square. The final PathFinder search still avoids traffic.
let field
function priority(room, source, dock, team) {
  if (dock.stats.ground < 50) return
  const post = pos(room.name, source.post)
  const cars = team.filter(c => c.room.name === room.name && c.memory.role === 'rc' &&
    !c.memory.returning && !c.memory.extra && !c.store[E] && c.pos.inRangeTo(post, 9))
  if (cars.length < 2) return
  const goals = dock.piles.filter(p => p.left >= 50).map(p => tile(p.drop.pos))
  if (!goals.length) return
  const key = [room.name, tile(post), ...goals].join('/')
  if (!field || field.key !== key || Game.time - field.time > 200) {
    const terrain = Game.map.getRoomTerrain(room.name)
    const d = new Int16Array(2500).fill(32767)
    const queue = new Uint16Array(2500)
    let size = 0
    for (const o of room.find(FIND_STRUCTURES)) if (obstacle(o)) d[tile(o.pos)] = -1
    for (const o of room.find(FIND_SOURCES).concat(room.find(FIND_MINERALS), room.controller))
      d[tile(o.pos)] = -1
    d[tile(post)] = -1
    const add = (k, cost) => {
      if (d[k] !== 32767) return
      const x = k % 50, y = Math.floor(k / 50)
      if (x === 0 || x === 49 || y === 0 || y === 49 || (terrain.get(x,y) & TERRAIN_MASK_WALL)) {
        d[k] = -1
        return
      }
      d[k] = cost
      queue[size++] = k
    }
    const around = (k, cost) => {
      for (let row = k - 50; row <= k + 50; row += 50)
        for (let n = row - 1; n <= row + 1; n++) add(n, cost)
    }
    for (const k of goals) around(k, 0)
    for (let i = 0; i < size; i++) around(queue[i], d[queue[i]] + 1)
    field = { key, time:Game.time, d }
  }
  const rank = c => field.d[tile(c.pos)] < 0 ? 32767 : field.d[tile(c.pos)]
  const first = cars.sort(by(rank))[0]
  if (rank(first) < 32767) return first
}

// The second source is never staffed speculatively. One empty spare may
// recover its existing backlog if the primary still has two thirds capacity.
// Keep a trip assignment until return, depletion or the bounded timeout.
function assignExtra(room, home, info, team, status) {
  const spare = info.spare
  const trucks = team.filter(c => c.memory.role === 'rc')
  for (const t of trucks) {
    const m = t.memory
    if (m.extra && (m.extra !== spare?.id || Game.time > m.until ||
        (m.returning && !t.store[E]))) {
      delete m.extra
      delete m.pickup16
      if (t.store[E]) m.returning = true
    }
  }
  if (!spare) return
  const alternate = loading(room, spare, {})
  const extra = trucks.find(t => t.memory.extra)
  const stock = status.spareStock = alternate.stats.ground
  if (extra) {
    if (!stock || extra.store[E] && extra.store.getFreeCapacity(E) <= 50) {
      if (extra.store[E]) extra.memory.returning = true
      else delete extra.memory.extra
    }
    return alternate
  }
  if (stock <= 300 || trucks.length < 3 || status.pickup.ground > 300) return alternate
  const idle = trucks.find(t => !t.store[E] && t.room.name === home &&
    t.ticksToLive > 2 * spare.cost + 50 && !isEdge(t.pos))
  const cap = t => t.getActiveBodyparts(CARRY) * CARRY_CAPACITY
  const available = trucks.reduce((n,t) => n + cap(t), 0)
  const cycle = Math.max(info.source.steps + info.source.cost + 6, info.travel || 0)
  if (idle && available - cap(idle) >= Math.max(2 * available / 3, 5 * cycle)) {
    idle.memory.extra = spare.id
    idle.memory.until = Game.time + 2 * spare.cost + 50
    delete idle.memory.pickup16
    status.diverted = idle.name
  }
  return alternate
}

function work(c, sp, team, locals, info, state, dock, alternate) {
  const m = c.memory,
    source = m.extra && info.spare && alternate ? info.spare : info.source
  const dest = m.target
  if (m.role === 'rc') {
    if (!c.store[E]) {
      m.returning = false
      if (c.room.name === sp.room.name && !m.leftAt) m.leftAt = Game.time
    }
    if (
      c.store[E] &&
      (!c.store.getFreeCapacity(E) ||
        c.ticksToLive < source.cost + 10 ||
        !team.some((t) => t.memory.role === 'rm'))
    )
      m.returning = true
    if (m.returning) {
      if (!m.returnAt) m.returnAt = Game.time
      delete m.pickup16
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
          !t.memory.returning && !t.memory.extra &&
          t.pos.isNearTo(c) &&
          t.store.getFreeCapacity(E),
      )
      .sort(by((t) => -t.store[E]))[0]
    if (truck && c.store[E]) c.transfer(truck, E)
    if (src.energy) c.harvest(src)
  } else if (m.role === 'rc') {
    if (c.pos.isEqualTo(post)) return cross(c, sp.room.name, source.back)
    if (c.pos.inRangeTo(post, 2) && !m.dockAt) m.dockAt = Game.time
    collect(c, post, src, m.extra && alternate ? alternate : dock)
  }
}

function schedule(sp, team, info, state) {
  const cap = sp.room.energyCapacityAvailable
  const miner = team.find(c => c.memory.role === 'rm' && !c.spawning)
  if (!info?.source || !miner || cap < 450 || sp.room.controller.level < 2) return
  const pairs = Math.min(6, Math.floor(cap / 100))
  const extraction = Math.min(10, miner.getActiveBodyparts(WORK) * HARVEST_POWER)
  const value = territory.invest(info, cap, extraction, 4 * pairs * CARRY_CAPACITY, Game.time)
  if (!value.recent || value.net <= 0) return
  const reserved = info.ctrl && !state.denied && cap >= 650 && sp.room.controller.level >= 3 && value.gain > 650
  const goal = Math.min(4, Math.ceil(value.cycle * (reserved ? extraction : 5) / (pairs * CARRY_CAPACITY)))
  const refill = Math.min(20, 10 * Memory.v13eStatus?.paths?.sources?.length || 10)
  return sustain.fleet(team.filter(c => c.memory.role === 'rc'), info, pairs, goal, refill)
}

function prepare(sp, P, crew) {
  const state = Memory.v13e.outposts
  const target = state?.target
  if (!target) return
  const info = state.rooms[target]
  const team = crew.filter(c => c.memory.remote && c.memory.target === target && !c.memory.evacHome)
  const locals = crew.filter(c => !c.memory.remote && c.room.name === sp.room.name && !c.spawning)
  return sustain.budget(sp, target, info, team, schedule(sp, team, info, state), readyForRemote(locals, P))
}

function readyForRemote(locals, P) {
  const healthy = r => locals.filter(c => c.memory.role === r && c.ticksToLive > 145).length
  return healthy('m') >= Math.min(2, P.coords[0].length) && healthy('c') >= 2 && healthy('u') >= 1
}

function demand(sp, team, info, state) {
  const cap = sp.room.energyCapacityAvailable,
    value = territory.estimate(info, cap).net
  if (value <= 0 || cap < 450 || sp.room.controller.level < 2) return
  const miner = team.find((c) => c.memory.role === 'rm')
  if (!miner) {
    const work = cap >= 650 ? 5 : cap >= 550 ? 4 : 3
    return ['rm', [...Array(work).fill(WORK), CARRY, MOVE, MOVE]]
  }
  const trucks = team.filter((c) => c.memory.role === 'rc')
  const carry = trucks.reduce((n, c) => n + c.getActiveBodyparts(CARRY) * CARRY_CAPACITY, 0)
  const committed = trucks.reduce((n, c) => n + (c.memory.extra ? 0 : c.getActiveBodyparts(CARRY) * CARRY_CAPACITY), 0)
  const extraction = Math.min(10, miner.getActiveBodyparts(WORK) * HARVEST_POWER)
  const roi = territory.invest(info, cap, extraction, committed, Game.time)
  const cycle = roi.cycle
  info.investment = roi
  const available = info.ctrl && !state.denied && cap >= 650 && sp.room.controller.level >= 3
  // One CLAIM maintains almost no reserve buffer. Include the next worker's
  // travel and birth time, but never stack orders or bypass the ROI test.
  const reservers = team.filter(c => c.memory.role === 'rv')
  const lead = available ? Math.min(100, info.ctrl.cost + 2 * CREEP_SPAWN_TIME + 8) : 0
  const replace = reservers.length === 1 && reservers[0].ticksToLive <= lead &&
    info.reserved + reservers[0].ticksToLive <= lead
  if (
    available &&
    roi.profitable &&
    info.reserved < 100 &&
    (!reservers.length || replace)
  )
    return ['rv', [CLAIM, MOVE]]
  const pairs = Math.min(6, Math.floor(cap / 100))
  const canPay = available && territory.invest(info, cap, extraction, 4 * pairs * CARRY_CAPACITY, Game.time).gain > 650
  const desired = canPay ? extraction : 5
  const renewal = schedule(sp, team, info, state)
  if (renewal?.due && trucks.length < 2 * renewal.goal)
    return ['rc', [...Array(pairs).fill(CARRY), ...Array(pairs).fill(MOVE)]]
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
  const ready = readyForRemote(locals, P)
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
  if (!state.transit) state.transit = {}
  for (const [name, room] of Object.entries(Game.rooms)) {
    const pass = expansion.passage(room,sp.owner.username)
    state.transit[name] = {seen:now,safe:pass.ok,reason:pass.reason}
  }
  const known = {...Game.rooms}
  for (const [name, cache] of Object.entries(state.transit))
    if (!known[name] && now - cache.seen <= transitAge(state,name))
      known[name] = {__transit:true,safe:cache.safe,reason:cache.reason}
  const names = []
  const frontier = [[home]]
  while (frontier.length) {
    const path = frontier.shift()
    if (path.length >= 4) continue
    for (const name of Object.values(Game.map.describeExits(path.at(-1)) || {})) {
      if (path.includes(name) || expansion.type(name) === 'center' || expansion.type(name) === 'unknown' ||
          (!ordinary(name) && !Game.rooms[name])) continue
      if (path.length > 1 && !expansion.passage(known[path.at(-1)], sp.owner.username).ok) continue
      if (!names.includes(name)) names.push(name)
      if (path.length < 3 && known[name] && expansion.passage(known[name], sp.owner.username).ok)
        frontier.push([...path, name])
    }
  }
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
  const rank = (n) => -territory.estimate(rooms[n], sp.room.energyCapacityAvailable).net
  if (!keep(state.target)) state.target = names.filter(n => fresh(n) && rank(n) < 0).sort(by(rank))[0] || null
  const target = (status.target = state.target)
  const info = rooms[target]
  // Settle transfers before reassigning anyone, crediting the origin line.
  for (const c of units) {
    const m = c.memory
    if (m.arrived !== undefined) {
      const delta = Math.max(0, m.arrived - c.store[E])
      const old = rooms[m.target]
      if (old) territory.credit(old, delta, m.trip, now)
      if (delta > 0) delete m.leftAt
      delete m.trip
      state.delivered += delta
      delete m.arrived
    }
    if (m.target !== target || (m.returning && !c.store[E])) {
      delete m.leftAt
      delete m.dockAt
      delete m.returnAt
      delete m.pickup16
      delete m.extra
    }
  }
  if (target && fresh(target)) {
    // Reuse withdrawn crews only after they reach home and unload. Scouts and
    // reservers have separate orders. Don't spend another room's CLAIM here.
    const count = role => units.filter(t => t.memory.role === role && t.memory.target === target).length
    for (const c of units) {
      const m = c.memory
      if (m.target === target || c.spawning || c.room.name !== home || c.store[E] ||
          c.ticksToLive < info.source.cost * 3 + 50) continue
      if ((m.role === 'rm' && !count('rm')) ||
          (m.role === 'rc' && count('rm') && count('rc') < 4)) {
        m.target = target
        delete m.gate
        delete m._move
      }
    }
  }
  const team = units.filter(
    (c) => c.memory.target === target && !c.spawning && c.memory.role !== 'scout',
  )
  const scout = units.find((c) => c.memory.role === 'scout')
  const transitCheck = target && info?.path?.slice(1,-1)
    .find(n => now-(state.transit[n]?.seen||0)>100)
  const explore = transitCheck || names
    .filter((n) => territory.due(rooms[n], now, target))
    .sort(by((n) => {
      const i = rooms[n]
      // Recheck a previously productive line before unrelated neighbors.
      if (!target && i.source && i.delivered && i.blocked === 'passer') return -2
      if (!target && i.source && i.delivered && !i.blocked) return -1
      return i.seen || 0
    }))[0]
  status.phase = target ? 'mining' : explore ? 'survey' : 'wait'
  status.reserved = Math.max(0, (info?.reserved || 0) - (info ? now - info.seen : 0))
  status.explore = explore || null
  status.ready = ready
  status.territory = names.map(name => {
    const i = rooms[name]
    return {name, owner:i.owner, reservation:i.reservation, seen:i.seen, blocked:i.blocked,
      retry:i.retry, delivered:i.delivered || 0, lastUnload:i.lastUnload, net:i.value}
  })
  const dock = target && Game.rooms[target] && loading(Game.rooms[target], info.source, status)
  const alternate = dock && assignExtra(Game.rooms[target], home, info, team, status)
  const first = dock && priority(Game.rooms[target], info.source, dock, team)
  if (first) units.unshift(units.splice(units.indexOf(first), 1)[0])
  for (const c of units) {
    const m = c.memory
    if (c.spawning) continue
    roles[m.role] = (roles[m.role] || 0) + 1
    if (m.role === 'scout') {
      if (explore && c.room.name !== explore) {
        m.target = explore
        if (cross(c, explore) === false) {
          rooms[explore].blocked = 'no-exit'
          rooms[explore].retry = now + REVIEW
        }
      } else homeward(c, sp)
    } else if (!target || m.target !== target) {
      if (c.room.name === home && c.store[E]) unload(c, sp, locals)
      else homeward(c, sp)
    } else work(c, sp, team, locals, info, state, dock, alternate)
  }
  status.delivered = state.delivered
  status.investment = info?.investment
  if (
    !ready ||
    sp.spawning ||
    v.lastSpawn === now ||
    v.infra?.paid === now ||
    sp.room.energyAvailable < (Memory.v13eStatus?.sustain?.reserve || sp.room.energyCapacityAvailable) ||
    Object.values(Game.creeps).some((c) => c.spawning && !c.id && c.room.name === home)
  )
    return
  let order
  if (target && Game.rooms[target]) order = demand(sp, team, info, state)
  // A scout may have just reported a room, and left before production was
  // affordable. Retain fresh intel to send a first worker there.
  if (target && !order && !team.some(c => c.memory.role === 'rm') && fresh(target)) order = demand(sp, team, info, state)
  status.investment = info?.investment
  if (!order && !scout && explore) order = ['scout', [MOVE]]
  if (!order) return
  const [role, body] = order
  if (sp.room.energyAvailable < sp.room.energyCapacityAvailable &&
      (role !== 'rc' || !schedule(sp, team, info, state)?.due)) return
  const memory = { role, remote: true, v13e: true, home, target: role === 'scout' ? explore : target }
  if (sp.spawnCreep(body, 'v13e-' + role + '-' + now, { memory }) === OK) {
    status.spawned = role
    v.lastSpawn = now
  }
}

module.exports = { run, prepare, loading, collect, assignExtra, priority }

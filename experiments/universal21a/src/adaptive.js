'use strict'
const scale = require('scale')
const fleet = require('fleet16')
const supply = require('supply')
const economy = require('economy')
let previous, run
exports.loop = function (sp, plan, crew, defense, war) {
  if (previous !== plan) {
    run = prepare(plan)
    previous = plan
  }
  return run(sp, crew, defense, war)
}

// Cache coordinates only. All world objects are resolved on each tick.
function prepare(P) {
  const E = RESOURCE_ENERGY,
    names = P.rooms
  const transit = require('transit'),
    colony = require('colony'),
    infra = require('infra')
  const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
  const pt = (x, y, j = 0) => new RoomPosition(x, y, names[j])
  const base = pt(...P.spawn),
    ctrl = pt(...P.controllers[0])
  const wet = (p, j) => P.terrain[j][p.y * 50 + p.x] === '2'
  function around(p, r, j) {
    const cells = []
    for (let y = p.y - r; y <= p.y + r; y++)
      for (let x = p.x - r; x <= p.x + r; x++) {
        if (x <= 0 || y <= 0 || x >= 49 || y >= 49 || P.terrain[j][y * 50 + x] === '1') continue
        if (!j && x === base.x && y === base.y) continue
        cells.push(pt(x, y, j))
      }
    return cells
  }
  function by(score) {
    return (a, b) => score(a) - score(b)
  }
  const home = P.coords[0].map(([x, y], i) => {
    const pos = pt(x, y),
      bay = pt(...P.docks[i]),
      posts = [pt(...P.posts[i])]
    const weight = P.costs[i]
    const delivery = Math.max(dist(pos, ctrl) - 3, weight - P.costs[4])
    return { i, j: 0, pos, bay, posts, weight, delivery }
  })
  const fields = home
  // Reserve the outside edge of the controller square for the trucks. Workers
  // are assigned inside-out so they can walk to their seats during expansion.
  const area = around(ctrl, 3, 0)
  const used = new Set(home.flatMap((f) => [f.bay, ...f.posts]).map((p) => p.y * 50 + p.x)),
    bays = [],
    seats = []
  for (let i = 0; i < 4; i++) {
    const choices = area
      .filter(
        (p) =>
          dist(p, ctrl) === 3 &&
          !used.has(p.y * 50 + p.x) &&
          around(p, 1, 0).some((q) => dist(q, ctrl) > 3),
      )
      .map((p) => {
        const ns = area.filter((q) => !used.has(q.y * 50 + q.x) && dist(q, p) === 1)
        const score = -10 * ns.length + dist(p, base) * 0.5 + 4 * wet(p, 0)
        return { p, ns, score }
      })
      .sort(by((o) => o.score))
    if (!choices.length || !choices[0].ns.length) break
    const { p, ns } = choices[0]
    bays.push(p)
    used.add(p.y * 50 + p.x)
    for (const q of ns.sort(by((q) => dist(q, ctrl) + wet(q, 0)))) {
      used.add(q.y * 50 + q.x)
      seats.push({ p: q, bay: i })
    }
  }
  if (!seats.length) {
    // Pocket controllers may have a reachable pair entirely inside range 3.
    for (const p of area) {
      if (used.has(p.y * 50 + p.x)) continue
      const peer = area.find((q) => !used.has(q.y * 50 + q.x) && dist(p, q) === 1)
      if (peer) {
        bays.push(p)
        seats.push({ p: peer, bay: 0 })
        break
      }
    }
  }
  const work = [WORK, WORK, CARRY, MOVE]
  const truck = [CARRY, CARRY, CARRY, MOVE, MOVE, MOVE]
  const roster = []
  function add(role, f, slot, body) {
    const key = role + f.i + '-' + slot
    roster.push({ key, role, field: f.i, slot, body })
  }
  const mine = (f, s) => add('m', f, s, work)
  const haul = (f, s) => add('c', f, s, truck)
  let n = 0
  function seat() {
    if (n >= Math.min(seats.length, P.upgraders || 14)) return
    add('u', home[n % home.length], n, work)
    n++
  }
  const [a, b] = home
  mine(a, 0)
  haul(a, 0)
  seat()
  if (b) {
    mine(b, 0)
    haul(b, 0)
  }
  haul(a, 1)
  seat()
  if (b) haul(b, 1)
  seat()
  seat()
  const go = transit.go
  const loaded = (tr, p, range = 0) => economy.loadedGo(tr, p, range, go)
  const travel = (c, p, f, range = 0) => go(c, p, range, f.i)
  function request(crew, sp, order) {
    const scaled = scale.planSpawn({ crew, sp, order, fields, P, seatCount: seats.length })
    if (scaled) {
      const room = sp.room
      if (!scaled.idle) {
        const scCost = scale.costOf(scaled.body)
        if (!sp.spawning && room.energyAvailable >= scCost &&
            colony.spawn(sp, scaled.body, scaled.name, { memory: scaled.memory }) === OK) {
          if (scaled.scaled) Memory.v13e.scaledSpawns = (Memory.v13e.scaledSpawns || 0) + 1
          if (economy.current()) economy.current().spawn = scaled.memory.role
        }
      }
      return Math.max(room.energyCapacityAvailable - room.energyAvailable, Memory.v13e.infra?.need || 0)
    }
    // Count a replacement only once. Give single-post miners time to walk in.
    const occupied = new Set(
      crew
        .filter((c) => {
          const role = c.memory.role
          const lead =
            role === 'm'
              ? Math.max(50, Math.ceil(2.5 * P.costs[c.memory.field]) + 45)
              : role === 'c'
                ? 40
                : 0
          return c.spawning || c.ticksToLive > lead
        })
        .map((c) => c.memory.key),
    )
    const next =
      roster.find(
        (s) => s.role === 'm' && !occupied.has(s.key) && crew.some((c) => c.memory.key === s.key),
      ) || roster.find((s) => !occupied.has(s.key))
    const costOf = (body) => body.reduce((n, k) => n + BODYPART_COST[k], 0)
    const room = sp.room
    let body, name, memory
    if (
      order &&
      (!next || (roster.indexOf(next) >= 7 && next.role !== 'm' && next.role !== 'c')) &&
      costOf(order.body) <= room.energyCapacityAvailable
    ) {
      body = order.body
      name = order.name
      memory = order.memory
    } else if (next) {
      const { key, role, field, slot } = next
      body = next.body
      // Improved single-seat production as soon as the first Extensions
      // are online. A powerless colony must still be able to restart at 300.
      if (
        role === 'm' &&
        crew.some((c) => c.memory.role === 'm') &&
        room.energyCapacityAvailable >= 450
      ) {
        body =
          room.energyCapacityAvailable >= 550
            ? [WORK, WORK, WORK, WORK, CARRY, MOVE, MOVE]
            : [WORK, WORK, WORK, CARRY, MOVE, MOVE]
      }
      if (next === roster[1] && (Game.time - Memory.v13e.since < 500 || crew.length <= 2))
        body = [CARRY, MOVE]
      name = key + '-' + Game.time
      memory = { key, role, field, slot }
    }
    const cost = body ? costOf(body) : 0
    if (body && !sp.spawning && room.energyAvailable >= cost &&
        colony.spawn(sp, body, name, { memory }) === OK && economy.current())
      economy.current().spawn = memory.role
    if (room.controller.level >= 2)
      return Math.max(
        0,
        room.energyCapacityAvailable - room.energyAvailable,
        Memory.v13e.infra?.need || 0,
      )
    const refill = sp.store.getFreeCapacity(E)
    return Math.min(
      refill,
      Math.max(
        Memory.v13e.infra?.need || 0,
        cost - room.energyAvailable,
        Game.time - Memory.v13e.since > 300 && sp.store[E] < 100 ? refill : 0,
      ),
    )
  }
  return function tick(sp, local, defense, war) {
    const controller = sp.room.controller
    const crew = local.filter((c) => !c.memory.infra)
    // During bootstrap only the recovery queue can spend Spawn energy.
    const live = crew.filter((c) => !c.spawning)
    const workers = [],
      miners = [],
      trucks = []
    for (const c of live) {
      const m = c.memory
      if (!fields[m.field]) m.field = 0
      if ((m.role === 'u' || m.role === 'w') && !seats[m.slot]) {
        if (!seats.length) continue
        m.slot = 0
      }
      if (m.role === 'c') trucks.push(c)
      else if (m.role === 'm') miners.push(c)
      else {
        m.graduated = true
        workers.push(c)
      }
    }
    const piles = sp.room.find(FIND_DROPPED_RESOURCES).filter((p) => p.resourceType === E)
    const stores = bays.map((bay) => piles.find((p) => p.pos.isEqualTo(bay)))
    economy.start(sp, workers, stores, war)
    const order = war?.restart ? null : infra.run({ sp, crew, P, home, local, defense })
    const flows = fields.map((f) => {
      const room = Game.rooms[names[f.j]]
      const src = room && room.find(FIND_SOURCES).find((s) => s.pos.isEqualTo(f.pos))
      const team = miners.filter((c) => c.memory.field === f.i)
      const stored = team.reduce((n, m) => n + m.store[E], 0)
      return { f, src, team, stored, loaders: [] }
    })
    // Sampling is independent of the spawn queue. A changed capacity goal
    // affects new orders and empty trucks finishing a trip, never loaded ones.
    fleet.observe(sp, P, flows, piles, trucks)
    for (const d of flows) {
      const base = scale.targetCarry(d.f)
      d.goal = economy.carry(sp, d.f, base, fleet.target(sp, P, d.f, base))
    }
    let need = war?.restart
      ? Math.max(0, sp.room.energyCapacityAvailable - sp.room.energyAvailable)
      : request(crew, sp, order)
    const scaled = controller.level >= 3 && sp.room.energyCapacityAvailable >= (P.steps[4] > 25 ? 650 : 700)
    const lines = scaled && Memory.v13e.fleet16?.lines
    // Return empty vehicles to a productive field with the smallest share of
    // its desired fleet. Include full trucks still en route in the allocation.
    const allocation = fields.map(() => 0)
    for (const c of trucks) allocation[c.memory.field] += scale.parts(c, CARRY)
    for (const c of trucks) {
      const m = c.memory
      if (!c.store[E] && m.out) {
        m.out = false
        delete m.dock
        delete m.fromStorage
        delete m.saveUntil
        const cParts = scale.parts(c, CARRY)
        allocation[m.field] -= cParts
        const candidates = flows.filter((d) => d.team.length)
        const rank = (d) =>
          allocation[d.f.i] / d.goal -
          d.stored / 650 +
          (d.src && !d.src.energy && !d.stored ? 0.4 : 0) +
          (m.field === d.f.i ? 0 : 0.08)
        if (candidates.length)
          m.field = lines
            ? supply.choose(candidates, rank, allocation, m.field, cParts, lines)
            : candidates.sort(by(rank))[0].f.i
        allocation[m.field] += cParts
      }
      if (!c.store.getFreeCapacity(E)) m.out = true
    }
    const draw = economy.draw(sp, trucks, need, defense, go)
    const protectedTruck = !war?.restart && scaled && Memory.v13eSupplyOff !== true &&
      supply.plan({ sp, workers, trucks, seats, bays, stores, need, flows })
    for (const t of trucks)
      if (!t.memory.out && t !== draw) flows[t.memory.field].loaders.push(t)
    for (const { f, src, team, loaders } of flows) {
      const local = loaders
        .filter((t) => t.room.name === names[f.j])
        .sort(by((t) => dist(t.pos, f.bay) - t.store[E] / 200))
      const dockManager = require('dock')
      const active = dockManager.select(local, team, f.bay)
      const departing = active && dockManager.monitor(active)
      for (const t of loaders) {
        if (t === active && departing) continue
        if (t !== active && t.room.name === names[f.j]) go(t, f.bay, 2)
        else travel(t, f.bay, f)
      }
      let free = active && !departing ? active.store.getFreeCapacity(E) : 0
      if (active && free) {
        const drop = active.room
          .find(FIND_DROPPED_RESOURCES)
          .find((p) => p.resourceType === E && active.pos.isNearTo(p))
        if (drop && active.pickup(drop) === OK) free -= Math.min(free, drop.amount)
      }
      for (const m of team) {
        const post = f.posts[0]
        if (!src || !post) continue
        // During lead-time replacement, queue off the only mining tile.
        if (team.some((c) => c !== m && c.pos.isEqualTo(post))) {
          go(m, post, 2)
          continue
        }
        // Bootstrap the first light truck from one short trip if necessary.
        if (!trucks.length && need && (m.memory.shuttle || m.store[E] >= Math.min(48, need))) {
          if (m.pos.isNearTo(sp)) {
            m.transfer(sp, E, Math.min(need, m.store[E]))
            m.memory.shuttle = false
            go(m, post)
          } else {
            m.memory.shuttle = true
            go(m, sp.pos, 1)
          }
          continue
        }
        go(m, post)
        let space = m.store.getFreeCapacity(E)
        if (free && m.store[E] && m.pos.isNearTo(active)) {
          const amount = Math.min(free, m.store[E])
          if (m.transfer(active, E, amount) === OK) {
            free -= amount
            space += amount
          }
        }
        if (
          src.energy &&
          (space >= m.getActiveBodyparts(WORK) * HARVEST_POWER || m.getActiveBodyparts(WORK) >= 4) &&
          m.pos.isNearTo(src)
        )
          m.harvest(src)
      }
      if (active && !departing) {
        const have = active.store.getCapacity(E) - free
        const finance =
          need &&
          have >= Math.max(36, need - dist(active.pos, base)) &&
          Game.time - Memory.v13e.since < 700
        if (have && (free <= 4 || finance || !src?.energy || active.ticksToLive < f.weight + 15))
          active.memory.out = true
      }
    }
    const received = new Set(),
      usedExt = new Set()
    const refill = require('defense').assign(defense, trucks, protectedTruck, need, sp)
    const assigned = bays.map(
      (p, i) =>
        (stores[i]?.amount || 0) +
        workers.filter((w) => seats[w.memory.slot].bay === i).reduce((n, u) => n + u.store[E], 0),
    )
    for (const tr of trucks.sort(
      by((t) => dist(t.pos, base) - (t.memory.refill && t.memory.refillEnd > Game.time ? 100 :
        t.memory.saveUntil >= Game.time ? 50 : 0)),
    )) {
      if (!tr.memory.out) continue
      if (tr === refill || tr === draw) continue
      const m = tr.memory,
        f = fields.find((o) => o.i === m.field),
        cargo = tr.store[E]
      if (tr.room.name !== names[0]) {
        travel(tr, base, f, 1)
        continue
      }
      // Guarantee a first upgrade after both miners spawn, before filling the whole roster.
      const firstUpgrade =
        controller.level === 1 &&
        !controller.progress &&
        miners.length >= home.length &&
        workers.some((u) => u.pos.inRangeTo(controller, 3)) &&
        m.field === 0
      if (need > 0 && cargo && !firstUpgrade && tr !== protectedTruck) {
        if (sp.room.controller.level >= 2) {
          const res = require('delivery').dispatch(tr, sp, loaded, usedExt, need)
          if (res) {
            delete m.dock
            need -= res.amount
            if (res.empty) travel(tr, f.bay, f)
            continue
          }
        } else {
          const n = Math.min(need, cargo)
          need -= n
          if (!tr.pos.isNearTo(sp)) go(tr, base, 1)
          else if (tr.transfer(sp, E, n) === OK && n === cargo) travel(tr, f.bay, f)
          continue
        }
      }
      if (need <= 0 && tr !== protectedTruck && economy.save(sp, tr, loaded)) continue
      const available = bays
        .map((p, i) => i)
        .filter((i) => workers.some((u) => seats[u.memory.slot].bay === i))
      if (!available.length) {
        go(tr, base, 2)
        continue
      }
      if (!available.includes(m.dock))
        m.dock = available.sort(by((i) => assigned[i] + dist(tr.pos, bays[i]) * 2))[0]
      const dock = bays[m.dock]
      assigned[m.dock] += cargo
      const peer = workers
        .filter(
          (u) =>
            !received.has(u) &&
            tr.pos.isNearTo(u) &&
            u.pos.inRangeTo(controller, 3) &&
            u.store.getFreeCapacity(E) >= 14,
        )
        .sort(by((u) => u.store[E]))[0]
      if (peer && cargo) {
        const n = Math.min(cargo, peer.store.getFreeCapacity(E))
        if (tr.transfer(peer, E, n) === OK) {
          received.add(peer)
          if (n === cargo) {
            travel(tr, f.bay, f)
            continue
          }
          loaded(tr, dock)
          continue
        }
      }
      if (tr.pos.isEqualTo(dock)) {
        tr.drop(E)
        travel(tr, f.bay, f)
      } else loaded(tr, dock)
    }
    for (const u of workers) {
      const seat = seats[u.memory.slot]
      go(u, seat.p)
      if (u.store[E] < Math.max(26, u.getActiveBodyparts(WORK) * 6) && !received.has(u)) {
        const pile = piles.find((p) => u.pos.isNearTo(p))
        if (pile && u.pickup(pile) === OK) received.add(u)
      }
      if (u.store[E] >= Math.max(18, u.getActiveBodyparts(WORK) * 4)) {
        const dry = workers.find(
          (c) =>
            c !== u &&
            c.store[E] <= Math.max(6, c.getActiveBodyparts(WORK) * 2) &&
            u.pos.isNearTo(c) &&
            !received.has(c),
        )
        if (dry && u.transfer(dry, E, Math.floor(u.store[E] / 2)) === OK) received.add(dry)
      }
      if (u.store[E] && u.pos.inRangeTo(controller, 3)) u.upgradeController(controller)
    }
  }
}

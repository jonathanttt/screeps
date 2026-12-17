const PLAN = require('plan')
// W2N2. The harness supplies only a plan. All energy and structures come from play.
const E = RESOURCE_ENERGY
const jobs = {
  m: ['miner', [WORK, WORK, CARRY, MOVE]],
  c: ['carrier', [CARRY, CARRY, CARRY, MOVE, MOVE, MOVE]],
  u: ['upgrader', [WORK, WORK, CARRY, MOVE]]
}
const order = PLAN.order.filter(k => k[0] !== 'u' || +k.slice(1) < (PLAN.upgraders || 10))
function go(c, p, range = 0) {
  if (!c.fatigue && !c.pos.inRangeTo(p, range))
    c.moveTo(p, {range, reusePath: 2, maxRooms: 1, ignoreCreeps: false})
}
// Separate the two shifts at x=25. Keep the approach to each dock open.
// Seat direct recipients first, then assistants within one step of them.
function seats(pt, dock, side) {
  const outer = side ? 28 : 22
  const points = []
  for (let y = Math.max(31, dock.y); y <= dock.y + 2; y++) {
    for (let i = 0; i < 3; i++) {
      const p = pt(outer + (side ? -i : i), y)
      if (!p.isEqualTo(dock)) points.push(p)
    }
  }
  return points.sort((a,b) => a.getRangeTo(dock) - b.getRangeTo(dock) || a.y - b.y)
}
module.exports.loop = function() {
  const sp = Game.spawns.Spawn1, room = sp.room, ctrl = room.controller
  const crew = Object.values(Game.creeps)
  const pt = (x,y) => new RoomPosition(x,y,room.name)
  for (const name in Memory.creeps) if (!Game.creeps[name]) delete Memory.creeps[name]
  const roster = new Set(crew.map(c => c.memory.job))
  const next = Game.time < (PLAN.retireAt || Infinity) && order.find(k => !roster.has(k))
  if (next && !sp.spawning) {
    const [role, body] = jobs[next[0]], n = +next.slice(1), route = n % 2
    sp.spawnCreep(body, next[0] + route + '-' + Game.time,
      {memory: {job: next, role, route, slot: Math.floor(n/2)}})
  }
  const sources = room.find(FIND_SOURCES).sort((a,b) => a.pos.x - b.pos.x)
  const piles = room.find(FIND_DROPPED_RESOURCES).filter(p => p.resourceType === E)
  const bins = PLAN.containers ? room.find(FIND_STRUCTURES).filter(o => o.structureType === STRUCTURE_CONTAINER) : []
  const sites = PLAN.containers ? room.find(FIND_MY_CONSTRUCTION_SITES) : []
  let need = next ? sp.store.getFreeCapacity(E) : 0
  for (const side of [0,1]) {
    const living = crew.filter(c => !c.spawning && c.memory.route === side)
    const miners = living.filter(c => c.memory.role === 'miner')
    const trucks = living.filter(c => c.memory.role === 'carrier')
    const workers = living.filter(c => c.memory.role === 'upgrader')
    const src = sources[side], d = side ? -1 : 1
    const load = pt(src.pos.x + 2*d, src.pos.y)
    const send = pt(...PLAN.docks[side]), chairs = seats(pt,send,side)
    const bin = bins.find(o => o.pos.isEqualTo(send))
    const site = sites.find(o => o.pos.isEqualTo(send))
    if (!bin && !site && side < PLAN.containers && Game.time >= (PLAN.buildAt || 0))
      room.createConstructionSite(send, STRUCTURE_CONTAINER)
    const stock = piles.find(p => p.pos.isEqualTo(send))
    let available = stock ? stock.amount : 0, supply = bin ? bin.store[E] : 0
    const ore = piles.filter(p => p.pos.isNearTo(src)).sort((a,b) => b.amount-a.amount)
    for (const t of trucks) {
      if (!t.store[E]) t.memory.out = false
      if (t.store[E] >= 144 || (!src.energy && t.store[E] && !ore.length && miners.every(m => !m.store[E])))
        t.memory.out = true
    }
    const incoming = trucks.filter(t => !t.memory.out).sort((a,b) =>
      a.pos.getRangeTo(load) - b.pos.getRangeTo(load) || a.name.localeCompare(b.name))
    const active = incoming[0]
    let free = active ? active.store.getFreeCapacity(E) : 0
    if (active) {
      const pile = ore.find(p => active.pos.isNearTo(p))
      if (pile && free && active.pickup(pile) === OK) free -= Math.min(free, pile.amount)
    }
    for (const other of incoming.slice(1)) go(other,pt(load.x+d,load.y+1))
    for (const m of miners) {
      const work = pt(src.pos.x+d, src.pos.y + [0,1,-1][m.memory.slot])
      // Bootstrap the second spawn without waiting 300 ticks for passive refill.
      if (PLAN.shuttle !== false && crew.length === 1 && need && m.store[E] >= Math.min(48,need)) {
        if (m.pos.isNearTo(sp)) {
          m.transfer(sp,E,Math.min(m.store[E],need))
          go(m,work)
        } else go(m,sp.pos,1)
        continue
      }
      go(m,work)
      let space = m.store.getFreeCapacity(E)
      if (free && m.store[E] && m.pos.isNearTo(active)) {
        const n = Math.min(free,m.store[E])
        if (m.transfer(active,E,n) === OK) { free -= n; space += n }
      }
      // A single overflow pile lets a lone miner work while the first hauler travels.
      if (src.energy && m.pos.isNearTo(src) && (space >= 4 || (!m.memory.slot && Game.time < 550)))
        m.harvest(src)
    }
    if (active) {
      if (free <= 6) active.memory.out = true
      else go(active,load)
    }
    const received = new Set()
    for (const tr of trucks.filter(t => t.memory.out)) {
      const cargo = tr.store[E]
      // A loading intent may be pending, so only spend cargo already on board.
      if (need) {
        if (tr.pos.isNearTo(sp) && cargo) {
          const n = Math.min(need,cargo)
          if (tr.transfer(sp,E,n) === OK) need -= n
          if (n === cargo) go(tr,load,1)
          else go(tr,send)
        } else go(tr,sp.pos,1)
        continue
      }
      if (bin && tr.pos.isNearTo(bin) && bin.store.getFreeCapacity(E) >= cargo) {
        if (tr.transfer(bin,E) === OK) go(tr,load,1)
        continue
      }
      // Give a full share on approach. Unload the rest in one tick so the
      // far haulers can still make a round trip in at most 30 ticks.
      if (PLAN.handoff !== false && !bin && tr.pos.isNearTo(send) && !tr.pos.isEqualTo(send)) {
        const u = workers.filter(w => tr.pos.isNearTo(w) && !received.has(w) && w.store[E] <= 14)
          .sort((a,b) => a.store[E]-b.store[E])[0]
        if (u) {
          const n = Math.min(cargo,u.store.getFreeCapacity(E))
          if (n && tr.transfer(u,E,n) === OK) {
            received.add(u)
            if (n === cargo) { go(tr,load,1); continue }
          }
        }
      }
      if (tr.pos.isEqualTo(send)) {
        tr.drop(E)
        go(tr,load,1)
      } else go(tr,send)
    }
    for (const u of workers) {
      go(u,chairs[u.memory.slot])
      if (!received.has(u) && u.store[E] <= 12) {
        if (available && u.pos.isNearTo(stock) && u.pickup(stock) === OK)
          available -= Math.min(available,u.store.getFreeCapacity(E))
        else if (supply && u.pos.isNearTo(bin)) {
          const n = Math.min(supply,u.store.getFreeCapacity(E))
          if (u.withdraw(bin,E,n) === OK) supply -= n
        }
      }
      if (u.store[E] >= 24 && u.pos.isNearTo(send)) {
        const peer = workers.find(w => !w.pos.isNearTo(send) && w.pos.isNearTo(u) &&
          w.store[E] <= 8 && !received.has(w))
        if (peer && u.transfer(peer,E,Math.min(u.store[E]-4,peer.store.getFreeCapacity(E))) === OK)
          received.add(peer)
      }
      if (u.store[E]) {
        if (site && u.pos.inRangeTo(site,3)) u.build(site)
        else if (u.pos.inRangeTo(ctrl,3)) u.upgradeController(ctrl)
      }
    }
  }
}

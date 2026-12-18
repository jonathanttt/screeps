const PLAN = require('plan')
// W2N2. The harness supplies only a plan. All energy and structures come from play.
const E = RESOURCE_ENERGY
const jobs = {
  m: ['miner', [WORK, WORK, CARRY, MOVE]],
  c: ['carrier', [CARRY, CARRY, CARRY, MOVE, MOVE, MOVE]],
  u: ['upgrader', [WORK, WORK, CARRY, MOVE]]
}
const order = PLAN.order.filter(k => k[0] !== 'u' || +k.slice(1) < (PLAN.upgraders || 10))
// A different investment order only applies to the opening. Retain the
// original priorities for all later replacements and the temporary 11th seat.
const starts = [
  [],
  ['m0','c0','m1','m2','c1','c2'],
  ['m0','c0','m1','c1','m2','c2'],
  ['m0','c0','m2','c2','m1','c1']
]
const opening = (starts[PLAN.rush] || []).filter(k => order.includes(k))
// A normal upgrader can work a vacant mining post during the opening.
// Start it ahead of the third permanent miner, who then takes over the post.
// Roster identity stays constant so later renewals follow the original order.
const trainees = Math.min(2,PLAN.apprentice || 0)
const training = order.slice()
for (let i=0; i<trainees; i++) {
  const u = 'u'+i, m = 'm'+(i+4)
  training.splice(training.indexOf(u),1)
  training.splice(training.indexOf(m),1)
  training.splice(training.indexOf(i ? 'm3' : 'c2'),0,u)
  training.splice(training.indexOf('u'+(i+2))+1,0,m)
}
function coverPost(side,slots,workers,miners) {
  if (side>=trainees || Game.time>=800) return
  const u = workers.find(w => w.memory.job==='u'+side)
  if (!u) return
  const permanent = slots.get('m'+(side+4))
  // Stop unloading when the successor is in the spawn. Bring the final
  // harvest directly to the controller instead of waiting for another truck.
  if (permanent && (permanent.some(m => !m.spawning) || u.store[E]>=44)) return
  workers.splice(workers.indexOf(u),1)
  miners.push(u)
  return u
}
const opener = PLAN.loadFirst === 50 ? 50 : 48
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
// Lead counts from the spawn request to the incumbent's last tick, including
// time spent collecting the 300 energy. Zero leaves S2's reactive policy intact.
const lead = {m: PLAN.leadM || 0, c: PLAN.leadC || 0, u: PLAN.leadU || 0}
function shifts(crew) {
  const slots = new Map()
  for (const c of crew) {
    const k = c.memory.job
    if (!slots.has(k)) slots.set(k,[])
    slots.get(k).push(c)
  }
  // A spawning creep already occupies its reservation. Never queue a third
  // occupant, even if the lead exceeds the remaining life of both generations.
  const next = Game.time < (PLAN.retireAt || Infinity) && (
    (Game.time < 650 && trainees && training.find(k => !slots.has(k))) ||
    (Game.time < 650 && opening.find(k => !slots.has(k))) ||
    order.find(k => !slots.has(k)) ||
    order.find(k => {
      const pair = slots.get(k)
      return lead[k[0]] > 0 && pair.length === 1 && !pair[0].spawning &&
        pair[0].ticksToLive <= lead[k[0]]
    }))
  return {slots,next}
}
function rotate(living,slots,pt,src,send,chairs,side,need) {
  const d = side ? -1 : 1
  const active = []
  for (const c of living) {
    const pair = slots.get(c.memory.job)
    if (pair.length === 1 || pair.some(o => o.spawning)) {
      active.push(c)
      continue
    }
    const other = pair[0] === c ? pair[1] : pair[0]
    const role = c.memory.role, slot = c.memory.slot
    if (role === 'carrier') {
      // Let the predecessor finish its delivery. Avoid loading a last trip
      // that would expire with a full hold en route to the controller.
      if (c.ticksToLive < other.ticksToLive && c.ticksToLive <= (need ? 10 : side ? 18 : 15)) {
        if (!c.store[E]) {
          go(c,pt(src.pos.x+4*d,src.pos.y-3-slot))
          continue
        }
        c.memory.out = true
      }
      active.push(c)
      continue
    }
    if (c.ticksToLive < other.ticksToLive) {
      active.push(c)
      continue
    }
    // Only the incumbent uses the production seat. Each successor waits on
    // its own flank, clear of the loading tile and the inbound carrier lane.
    let seat,park
    if (role === 'miner') {
      seat = pt(src.pos.x+d,src.pos.y+[0,1,-1][slot])
      park = slot === 0 ? pt(src.pos.x,src.pos.y+1) :
        pt(src.pos.x+d,src.pos.y+(slot === 1 ? 2 : -2))
    } else {
      seat = chairs[slot]
      park = slot === 0 ? pt(side ? 29 : 21,seat.y) :
        slot === 1 ? pt(25,seat.y+side) :
        pt((side ? 28 : 22)+d*(slot-2),send.y+2)
    }
    if (other.ticksToLive <= 1 && c.pos.isNearTo(seat) && other.pos.isEqualTo(seat) &&
        !c.fatigue && !other.fatigue) {
      // A simultaneous swap keeps the work square occupied on the next tick.
      c.move(c.pos.getDirectionTo(other.pos))
      other.move(other.pos.getDirectionTo(c.pos))
    } else go(c,park)
  }
  return active
}
// Charge the spawn before a shift change. Surplus then stays in the trucks
// and the miners' holds, where it does not decay like loose energy.
function drawFromSpawn(sp, next, crew, ctrl) {
  if (PLAN.refuel === false || next || sp.store[E] < 145) return false
  if (PLAN.reserveAt && Game.time >= PLAN.reserveAt && Game.time < (PLAN.releaseAt || 1510)) return false
  if (PLAN.tailAt && Game.time >= PLAN.tailAt && ctrl.level === 2) {
    // Count only energy already at the seats or on an outbound truck.
    const bound = crew.reduce((n,c) => n + (!c.spawning && (c.memory.role === 'upgrader' ||
      (c.memory.role === 'carrier' && c.memory.out)) ? c.store[E] : 0),0)
    if (ctrl.progress + bound >= ctrl.progressTotal) return false
  }
  return true
}
// Prefer short diversions with full payloads. One or two trips can refill a
// spawn, so the other trucks can keep feeding the controller. Re-evaluate each
// tick using actual cargo, never assuming a future pickup succeeded.
function dispatch(crew, sp, need) {
  if (!PLAN.spawnQuota || !need || Game.time < (PLAN.quotaAt || 1300)) return null
  const candidates = crew.filter(t => !t.spawning && t.memory.role === 'carrier' &&
    t.store[E] && (t.memory.out || !t.store.getFreeCapacity(E)))
  if (!candidates.length) return null
  const cost = t => t.pos.getRangeTo(sp) + Math.max(0,Math.min(need,100)-t.store[E])/10
  candidates.sort((a,b) => cost(a)-cost(b) || a.name.localeCompare(b.name))
  const selected = new Set()
  for (const t of candidates) {
    selected.add(t)
    need -= t.store[E]
    if (need <= 0 || selected.size >= PLAN.spawnQuota) break
  }
  return selected
}
// Only one extra near-side upgrader leaves its seat. A trip starts empty,
// takes direct transfers from miners and ends with transfers to the spawn
// or seated peers. The helper never upgrades or picks up other cargo on a trip.
// These boundaries let a replay audit the actual hand-offs via EVENT_TRANSFER.
function assistRun(workers, pt, src, send, sp, need, received) {
  // A two-CARRY courier takes one load to the other seats, then joins
  // their shift as a one-WORK upgrader. No cargo is created on conversion.
  const courier = PLAN.courier && workers.find(c => c.memory.job==='u10' &&
    (c.memory.haulStart || !c.memory.hauls))
  const u = courier || (!trainees && workers.find(c => c.memory.job === PLAN.assistJob))
  if (!u) return
  const mem = u.memory, t = Game.time
  const target = courier ? u.store.getCapacity(E) : Math.max(1, Math.min(50,PLAN.assistLoad || 48))
  if (mem.haulBack && !u.store[E]) {
    // Check the store after intents resolve, not the transfer return code.
    delete mem.haulStart
    delete mem.haulBack
    mem.dry = 0
    return
  }
  if (!mem.haulStart) {
    if ((!courier && (t < (PLAN.assistAt || 1) || t > (PLAN.assistEnd || Infinity))) ||
        u.ticksToLive < 95 || (mem.hauls || 0) >= (PLAN.assistTrips || 1)) return
    mem.dry = u.store[E] ? 0 : (mem.dry || 0)+1
    if (!mem.dry || mem.dry < (PLAN.assistDry || 1)) return
    mem.haulStart = t
    mem.hauls = (mem.hauls || 0)+1
  }
  const elapsed = t-mem.haulStart
  if (elapsed >= 45 && !u.store[E]) {
    // An exhausted mine or a blocked approach should not strand a worker.
    delete mem.haulStart
    mem.dry = 0
    return
  }
  workers.splice(workers.indexOf(u),1)
  if (u.store[E] >= target || (elapsed >= 32 && u.store[E])) mem.haulBack = true
  if (!mem.haulBack) {
    // Approach from the south, clear of the main truck's loading square.
    go(u,pt(src.pos.x,src.pos.y+1))
    let space = target-u.store[E]
    return {supplied:0, collect(m,queued) {
      if (!space || !m.store[E] || !m.pos.isNearTo(src) || !m.pos.isNearTo(u) ||
          (queued && !PLAN.assistPriority)) return 0
      const n = Math.min(space,m.store[E])
      if (m.transfer(u,E,n) !== OK) return 0
      space -= n
      return n
    }}
  }
  let supplied = 0
  if (PLAN.assistSpawn && need && u.pos.y <= sp.pos.y+1) {
    if (u.pos.isNearTo(sp)) {
      const n = Math.min(u.store[E],need)
      if (u.transfer(sp,E,n) === OK) supplied = n
    } else go(u,sp.pos,1)
  } else {
    // Stay beside the dock so the regular carrier can still unload there.
    const bay = pt(send.x-1,30)
    const peer = u.pos.y >= 30 && workers.filter(w => w.pos.y >= 31 &&
      w.pos.isNearTo(u) && w.store.getFreeCapacity(E) && !received.has(w))
      .sort((a,b) => a.store[E]-b.store[E])[0]
    if (peer && u.transfer(peer,E,Math.min(u.store[E],peer.store.getFreeCapacity(E))) === OK)
      received.add(peer)
    else go(u,bay)
  }
  return {supplied}
}
module.exports.loop = function() {
  const sp = Game.spawns.Spawn1, room = sp.room, ctrl = room.controller
  const crew = Object.values(Game.creeps).filter(c=>!c.memory.remote && c.memory.role!=='reserver')
  // The eleventh upgrader burns surplus near the first dock, then retires.
  if (PLAN.extraU && Game.time < PLAN.extraU && !order.includes('u10')) order.push('u10')
  if (Game.time >= PLAN.extraU && order.includes('u10')) order.splice(order.indexOf('u10'),1)
  const pt = (x,y) => new RoomPosition(x,y,room.name)
  for (const name in Memory.creeps) if (!Game.creeps[name]) delete Memory.creeps[name]
  const {slots,next:local} = shifts(crew)
  const remote=require('remote')
  const away=PLAN.reserve && ctrl.level>=3 ? null : remote.next()
  const count=Object.values(Game.creeps).filter(c=>c.memory.remote).length
  const priority=Game.time<750 && count<(PLAN.headStart||0)
  const visiting=away && (!local||priority)
  const next=visiting?null:local
  const demand=local||away
  let need = demand || (PLAN.reserve && ctrl.level>=3) ? sp.store.getFreeCapacity(E) : 0
  need-=remote.run(sp,need)
  if(PLAN.reserve && require('reserve').run(PLAN))return
  if(visiting&&!sp.spawning)sp.spawnCreep(away.body,away.name,{memory:away.memory})
  if (next && !sp.spawning) {
    const [role, body] = jobs[next[0]], n = +next.slice(1), route = n % 2
    const starter = Game.time<1200
    const m = starter && next==='m0' && PLAN.lightMiner
    const c = next==='c0' && PLAN.lightTruck && (starter || PLAN.repeat)
    const light = PLAN.lightRanks && (PLAN.lightRanks===2 || !starter) &&
      (next==='m4' || next==='m5')
    const first = PLAN.courier && next==='u10' ? [WORK,CARRY,CARRY,MOVE,MOVE] :
      light ? [WORK,CARRY,MOVE] :
      starter && next==='m0' && PLAN.dropStart?[WORK,WORK,MOVE]:
      c&&PLAN.tiny?[CARRY,MOVE]:m?[WORK,CARRY,MOVE]:c?[CARRY,CARRY,MOVE,MOVE]:body
    sp.spawnCreep(first, next[0] + route + '-' + Game.time,
      {memory: {job: next, role, route, slot: Math.floor(n/2)}})
  }
  const sources = room.find(FIND_SOURCES).sort((a,b) => a.pos.x - b.pos.x)
  const piles = room.find(FIND_DROPPED_RESOURCES).filter(p => p.resourceType === E)
  const bins = PLAN.containers ? room.find(FIND_STRUCTURES).filter(o => o.structureType === STRUCTURE_CONTAINER) : []
  const sites = PLAN.containers ? room.find(FIND_MY_CONSTRUCTION_SITES) : []
  const tombs = room.find(FIND_TOMBSTONES).filter(o => o.store[E])
  const drawBank = drawFromSpawn(sp,demand,crew,ctrl)
  const assigned = dispatch(crew,sp,need)
  const route=PLAN.routeGap ? require('routing')(crew,piles,pt) : null
  const received = new Set()
  for (const side of [0,1]) {
    const src = sources[side], d = side ? -1 : 1
    const load = pt(src.pos.x + 2*d, src.pos.y)
    const send = pt(...PLAN.docks[side]), chairs = seats(pt,send,side)
    const living = rotate(crew.filter(c => !c.spawning && c.memory.route === side),
      slots,pt,src,send,chairs,side,need)
    const miners = living.filter(c => c.memory.role === 'miner')
    const trucks = living.filter(c => c.memory.role === 'carrier')
    const workers = living.filter(c => c.memory.role === 'upgrader')
    const apprentice = coverPost(side,slots,workers,miners)
    const helper = !side && assistRun(workers,pt,src,send,sp,need,received)
    if (helper) need -= helper.supplied
    const bin = bins.find(o => o.pos.isEqualTo(send))
    const site = sites.find(o => o.pos.isEqualTo(send))
    if (!bin && !site && side < PLAN.containers && Game.time >= (PLAN.buildAt || 0))
      room.createConstructionSite(send, STRUCTURE_CONTAINER)
    const stock = piles.find(p => p.pos.isEqualTo(send))
    let available = stock ? stock.amount : 0, supply = bin ? bin.store[E] : 0
    const ore = piles.filter(p => p.pos.isNearTo(src)).sort((a,b) => b.amount-a.amount)
    // During gaps between replacements an otherwise full spawn stops regenerating.
    // One empty near hauler makes a short extra trip with that surplus.
    let bankRun = null
    if (!side && drawBank) {
      bankRun = trucks.find(t => !t.store[E] && t.memory.bankRun) ||
        trucks.find(t => !t.store[E] && t.pos.getRangeTo(send) <= 2)
      if (bankRun) {
        bankRun.memory.bankRun = true
        if (!bankRun.pos.isNearTo(sp)) go(bankRun,sp.pos,1)
        else if (bankRun.withdraw(sp,E,Math.min(bankRun.store.getFreeCapacity(E),sp.store[E])) === OK) {
          bankRun.memory.bankRun = false
          bankRun.memory.out = true
          go(bankRun,send)
        }
      }
    }
    for (const t of trucks) {
      if (t === bankRun) continue
      t.memory.bankRun = false
      if (!t.store[E]) t.memory.wait = 0
      if (!t.store[E]) t.memory.out = false
      if (!t.store.getFreeCapacity(E) || (!src.energy && t.store[E] && !ore.length && miners.every(m => !m.store[E])))
        t.memory.out = true
    }
    const incoming = trucks.filter(t => t !== bankRun && !t.memory.out).sort((a,b) =>
      a.pos.getRangeTo(load) - b.pos.getRangeTo(load) || a.name.localeCompare(b.name))
    const active = incoming[0]
    let free = active ? active.store.getFreeCapacity(E) : 0
    if (active) {
      const pile = ore.find(p => active.pos.isNearTo(p))
      const tomb = tombs.find(t => active.pos.isNearTo(t))
      if (tomb && free && active.withdraw(tomb,E) === OK) free -= Math.min(free,tomb.store[E])
      else if (pile && free && active.pickup(pile) === OK) free -= Math.min(free, pile.amount)
    }
    for (let i=1; i<incoming.length; i++) go(incoming[i],pt(load.x+d,load.y+i))
    for (const m of miners) {
      const post = m===apprentice ? 2 : m.memory.slot
      const work = pt(src.pos.x+d, src.pos.y + [0,1,-1][post])
      // The last mining action and the first step home can share a tick.
      // Price the actual first truck, not the spawn's entire free capacity.
      if (PLAN.early && !PLAN.dropStart && PLAN.shuttle !== false && crew.length === 1 && next === 'c0') {
        const cost = PLAN.lightTruck ? (PLAN.tiny ? 100 : 200) : 300
        const gap = Math.max(0,cost - sp.store[E])
        const trip = Math.max(1,m.pos.getRangeTo(sp)-1) * (PLAN.lightMiner ? 2 : 3)
        const ready = Math.min(opener,Math.max(1,gap-trip))
        const yieldNow = m.pos.isNearTo(src) && src.energy ? (PLAN.lightMiner ? 2 : 4) : 0
        if (gap && (m.memory.returning || (gap > trip && m.store[E]+yieldNow >= ready))) {
          if (m.pos.isNearTo(sp)) {
            if (m.store[E]) m.transfer(sp,E,Math.min(m.store[E],gap))
            m.memory.returning = false
            go(m,work)
          } else {
            if (yieldNow && m.store[E] < opener) m.harvest(src)
            m.memory.returning = true
            go(m,sp.pos,1)
          }
          continue
        }
        go(m,work)
        if (yieldNow) m.harvest(src)
        continue
      }
      // Bootstrap the second spawn without waiting 300 ticks for passive refill.
      if (!PLAN.dropStart && PLAN.shuttle !== false && crew.length === 1 && need && m.store[E] >= Math.min(48,need)) {
        if (m.pos.isNearTo(sp)) {
          m.transfer(sp,E,Math.min(m.store[E],need))
          go(m,work)
        } else go(m,sp.pos,1)
        continue
      }
      go(m,work)
      let space = m.store.getFreeCapacity(E)
      if (m===apprentice && slots.has('m'+(side+4))) {
        if (src.energy && m.pos.isNearTo(src) && space>=4) m.harvest(src)
        continue
      }
      const assisted = helper && helper.collect && helper.collect(m,free && m.pos.isNearTo(active))
      if (assisted) space += assisted
      else if (free && m.store[E] && m.pos.isNearTo(active)) {
        const n = Math.min(free,m.store[E])
        if (m.transfer(active,E,n) === OK) { free -= n; space += n }
      }
      // When the last truck is gone, pass the remainder to the new miner.
      const pair = slots.get(m.memory.job)
      if (pair.length === 2 && m.ticksToLive <= 1) {
        const fresh = pair[0] === m ? pair[1] : pair[0]
        if (!fresh.spawning && m.pos.isNearTo(fresh) && space === m.store.getFreeCapacity(E) && m.store[E])
          m.transfer(fresh,E,m.store[E])
        continue
      }
      // A single overflow pile lets a lone miner work while the first hauler travels.
      const yieldPerTick = m.getActiveBodyparts(WORK)*HARVEST_POWER
      if (src.energy && m.pos.isNearTo(src) && (!m.store.getCapacity(E) || space >= yieldPerTick || (!post && Game.time < 350)))
        m.harvest(src)
    }
    if (active) {
      // While buying the first workforce, depart as soon as the predicted
      // cargo plus passive generation in transit will pay for the next spawn.
      // Keep the ordinary full-load rule once the controller needs deliveries.
      const predicted = active.store.getCapacity(E) - free
      const due = need - Math.max(0,active.pos.getRangeTo(sp)-1)
      const advance = PLAN.early && Game.time < 400 && next && next[0] !== 'u' &&
        due > 0 && predicted >= Math.max(24,due)
      if (advance || !free || (free <= 6 && Game.time < 650)) active.memory.out = true
      else go(active,load)
    }
    for (const tr of trucks.filter(t => t !== bankRun && t.memory.out)) {
      const cargo = tr.store[E]
      // A loading intent may be pending, so only spend cargo already on board.
      if (need && (!assigned || assigned.has(tr))) {
        delete tr.memory.dock
        if (tr.pos.isNearTo(sp) && cargo) {
          const n = Math.min(need,cargo)
          if (tr.transfer(sp,E,n) === OK) need -= n
          if (cargo - n <= 75 || !workers.length) {
            tr.memory.out = false
            tr.memory.wait = 0
            go(tr,load,1)
          }
          else go(tr,send)
        } else go(tr,sp.pos,1)
        continue
      }
      if (bin && tr.pos.isNearTo(bin) && bin.store.getFreeCapacity(E) >= cargo) {
        if (tr.transfer(bin,E) === OK) go(tr,load,1)
        continue
      }
      const target=route ? route(tr,side) : side
      const depot=target===side?send:pt(...PLAN.docks[target])
      const receivers=target===side?workers:crew.filter(u=>!u.spawning&&u.memory.role==='upgrader'&&
        u.memory.route===target&&!u.memory.haulStart&&u.pos.inRangeTo(ctrl,3))
      // Pass energy on approach, then to up to four more seats. On the
      // last transfer start the return journey immediately. Extra stock
      // is left only if the shift cannot take it within the trip budget.
      const atDock = tr.pos.isEqualTo(depot)
      if (PLAN.handoff !== false && !bin && tr.pos.inRangeTo(depot,2) && cargo) {
        const u = receivers.filter(w => tr.pos.isNearTo(w) && !received.has(w) && w.store[E] < 42)
          .sort((a,b) => a.store[E]-b.store[E])[0]
        if (atDock) tr.memory.wait = (tr.memory.wait || 0) + 1
        if (u && (!atDock || tr.memory.wait <= (target ? PLAN.waitFar : PLAN.waitNear || 9))) {
          const n = Math.min(cargo,u.store.getFreeCapacity(E))
          if (tr.transfer(u,E,n) === OK) {
            received.add(u)
            if (n === cargo) {
              tr.memory.wait = 0
              if (!side && drawBank) {
                tr.memory.bankRun = true
                go(tr,sp.pos,1)
              } else go(tr,load,1)
            } else if (!atDock) go(tr,depot)
            continue
          }
        }
      }
      if (atDock) {
        // When the shift already holds a safe stock, return to the source
        // with a partial load instead of opening a new decaying pile.
        const hold = PLAN.cushion && Game.time >= (PLAN.reserveAt || 600) &&
          receivers.length >= 4 && receivers.every(u => u.store[E] >= 10) &&
          receivers.reduce((n,u) => n+u.store[E],0) >= PLAN.cushion*receivers.length
        if (hold) tr.memory.out = false
        else tr.drop(E)
        tr.memory.wait = 0
        go(tr,load,1)
      } else go(tr,depot)
    }
    for (const u of workers) {
      go(u,chairs[u.memory.slot])
      if (!received.has(u) && u.store[E] <= 25) {
        const tomb = tombs.find(t => u.pos.isNearTo(t))
        if (tomb && u.withdraw(tomb,E) === OK) received.add(u)
        else if (available && u.pos.isNearTo(stock) && u.pickup(stock) === OK)
          available -= Math.min(available,u.store.getFreeCapacity(E))
        else if (supply && u.pos.isNearTo(bin)) {
          const n = Math.min(supply,u.store.getFreeCapacity(E))
          if (u.withdraw(bin,E,n) === OK) supply -= n
        }
      }
      // Share with dry neighbours between deliveries, keeping enough to
      // upgrade this tick even when the transfer intent is resolved first.
      if (u.store[E] >= 18) {
        const peer = workers.filter(w => w !== u && w.pos.isNearTo(u) &&
          w.store[E] <= 8 && !received.has(w)).sort((a,b) => a.store[E]-b.store[E])[0]
        if (peer && u.transfer(peer,E,Math.floor((u.store[E]-peer.store[E])/2)) === OK)
          received.add(peer)
      }
      if (u.store[E]) {
        if (site && u.pos.inRangeTo(site,3)) u.build(site)
        else if (u.pos.inRangeTo(ctrl,3)) u.upgradeController(ctrl)
      }
    }
  }
}

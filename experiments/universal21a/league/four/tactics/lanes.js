'use strict'

// Store just the two edge tiles of each crossing, never whole paths or game objects.
function crossings(path, origin) {
  const legs = {}
  let prev = origin
  for (const p of path) {
    if (prev.roomName !== p.roomName) {
      const a = prev.roomName, b = p.roomName
      ;(legs[a] ||= {})[b] = [prev.x, prev.y]
      ;(legs[b] ||= {})[a] = [p.x, p.y]
    }
    prev = p
  }
  return legs
}
function gate(c, info, goal) {
  if (!info || info.path?.length !== 3 || c.memory.stuck >= 4) return null
  const m = c.memory
  const line = m.role === 'rv' ? info.ctrl :
    (info.spare && m.line === info.spare.id ? info.spare : info.source)
  return line?.legs?.[c.room.name]?.[goal] || null
}

// A full first vehicle establishes cycle measurements. Size subsequent orders
// to sustained unsatisfied demand, with one extra part for variability.
function size(max, d, capacity, guaranteed) {
  if (!capacity || guaranteed || d.contested || d.ground >= 200 || d.cycle > 150) return max
  return Math.min(max, Math.max(3, Math.ceil((d.goal-capacity)/50)+1))
}

// Reallocate only at home, after the last credit. A truck in flight is
// never reassigned, even when the destination changed ownership in transit.
function rotate(home, units, groups, fleet, bids, energy) {
  const lanes = new Map()
  for (const l of fleet) {
    const g = groups[l.room]
    const open = g.reach && !l.avoid && !l.info.until && !l.info.foreign && l.d.cycle <= 250
    lanes.set(l.source.id, {l, open, demand:l.d.goal-l.d.capacity, miner:l.d.miners,
      waiting:new Set()})
  }
  for (const c of units) {
    const m = c.memory
    if (c.spawning) lanes.get(m.line)?.waiting.add(m.role)
  }
  const cancel = new Set()
  let moved = 0
  for (const c of units) {
    const m = c.memory
    if (c.spawning || c.room.name !== home || c.store[energy] || c.ticksToLive < 180 ||
        (m.role !== 'rc' && m.role !== 'rm')) continue
    const old = lanes.get(m.line), car = m.role === 'rc'
    const payload = car ? c.store.getCapacity(energy) : 0
    if (old?.open) {
      if (!car || old.waiting.has('rm')) continue
      // Leave a buffer over full capacity. Avoid abandoning a pickup-only job.
      if (old.miner ? old.demand > -payload-50 :
          (old.l.d.ground == null || old.l.d.ground > 0 || old.l.crew.some(u=>u.memory.role==='rm'))) continue
    }
    let best, high = 0
    for (const lane of lanes.values()) {
      const {l,open,demand,miner,waiting} = lane
      if (!open || lane===old || waiting.has(m.role) || c.ticksToLive < l.d.cycle + 65) continue
      if (car ? !miner || demand < 50 : miner || l.crew.some(u=>u.memory.role==='rm')) continue
      const flow = car ? Math.min(payload,demand) : Math.min(l.d.capacity || 100,l.d.cycle*5)
      const value = (flow+Math.min(100,l.d.ground || 0)*Number(car)) / l.d.cycle *
        (l.info.back > l.info.paid ? 1.2 : 1) * (l.d.contested ? .75 : 1)
      if (value > high) { best=lane; high=value }
    }
    if (!best) continue
    if (old) {
      old.l.crew = old.l.crew.filter(u=>u!==c)
      if (car) old.demand += payload
    }
    if (car) best.demand -= payload
    else best.miner++
    best.l.crew.push(c)
    m.target=best.l.room
    m.line=best.l.source.id
    for (const key of ['slot','returning','leftAt','dockAt','returnAt','pickup16','_move','gate','withdrawn','stuck']) delete m[key]
    cancel.add(m.role+':'+m.line)
    moved++
  }
  // Let the next tick price remaining demand from the actual roster.
  if (moved) for (let j=bids.length-1;j>=0;j--) {
    if (cancel.has(bids[j].role+':'+bids[j].line)) bids.splice(j,1)
  }
  return moved
}

// Share fire on enemies inside the overlap of several guards' actual range.
// Prefer finishing an exposed weapon over spraying through several healers.
function focus(c, targets, force, score) {
  const reachable=targets.filter(x=>c.pos.getRangeTo(x)<=3)
  if (reachable.length < 2) return reachable[0]
  const nearby=force.filter(a=>!a.spawning && a.room.name===c.room.name && c.pos.getRangeTo(a)<=6)
  let best,high=-Infinity
  for (const x of reachable) {
    const damage=nearby.reduce((v,a)=>v+(a.pos.getRangeTo(x)<=3?10*a.getActiveBodyparts(RANGED_ATTACK):0),0)
    const armed=x.getActiveBodyparts(RANGED_ATTACK) || x.getActiveBodyparts(ATTACK)
    const n=score(x)+damage*28+Math.min(600,(x.hitsMax-x.hits)*2)+
      (damage>=x.hits ? armed ? 3300 : 700 : 0)
    if (n>high) { best=x; high=n }
  }
  return best
}
module.exports={crossings,gate,size,rotate,focus}

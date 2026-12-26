'use strict'

// Observer only. The triad has energy sources only, no boosts or dismantling.
// @screeps/engine src/processor/intents/creeps/{harvest,transfer,withdraw}.js
// log the actual amounts (withdraw logs the store as sender). pickup and drop
// are silent. Use the pre-move tile, not the creep's position after the tick.
function create(rooms, players, owner, C) {
  const homes = players.map(p => rooms[p.room])
  const scores = players.map(() => ({
    harvested: 0, picked: 0, dropped: 0, spent: 0, ground: 0, decay: 0,
    taken: 0, poached: 0, inbound: 0, outbound: 0, transit: 0, delivered: 0,
    capacityTicks: 0, cargoTicks: 0
  }))
  let prev = new Map(), piles = new Map(), last = 0
  const tile = o => rooms.indexOf(o.room)*2500 + o.y*50 + o.x
  function step(tick, all, logs) {
    if (tick !== last+1) throw Error('Energy ledger requires consecutive ticks starting at 1')
    last = tick
    const live = new Map(), floor = new Map(), drops = new Map(), stores = new Set()
    for (const s of scores) s.transit = s.ground = 0
    for (const o of all) {
      if (o.type === 'energy' && o.energy > 0) {
        floor.set(tile(o), {id:o._id, e:o.energy, i:-1, loads:0, rival:[]})
      } else if (o.type === 'container') {
        stores.add(tile(o))
      } else if (o.type === 'creep' && !o.spawning) {
        const a = prev.get(o._id)
        const i = a ? a.i : owner(o)
        if (i < 0) continue
        const ext = o.room !== homes[i], e = o.store?.energy || 0
        const cap = a?.cap ?? o.body.reduce((n,b)=>n+(b.type===C.CARRY ? C.CARRY_CAPACITY : 0),0)
        live.set(o._id, {o,i,e,ext,cap,exported:0,tag:0,mine:0,gain:0,give:0,use:0})
        if (ext) {
          scores[i].transit += e
          scores[i].capacityTicks += cap
          scores[i].cargoTicks += e
        }
      }
    }
    for (let j=0; j<logs.length; j++) {
      const raw = logs[j]
      if (!raw || raw === '[]') continue
      for (const {event,objectId,data} of Array.isArray(raw) ? raw : JSON.parse(raw)) {
        const a = prev.get(objectId)
        if (event === C.EVENT_TRANSFER && data.resourceType === 'energy') {
          const b = prev.get(data.targetId)
          if (b) b.gain += data.amount
          if (a) a.give += data.amount
        } else if (a && event === C.EVENT_HARVEST) {
          a.mine += data.amount
          if (rooms[j] !== homes[a.i]) scores[a.i].harvested += data.amount
        } else if (a && (event === C.EVENT_BUILD || event === C.EVENT_REPAIR ||
                         event === C.EVENT_UPGRADE_CONTROLLER)) {
          const n = data.energySpent ?? data.amount
          a.use += n
          if (a.ext) scores[a.i].spent += n
        }
      }
    }
    for (const [id,b] of live) {
      const a = prev.get(id)
      if (!a) continue
      const s = scores[b.i]
      const delta = b.e - a.e - a.mine - a.gain + a.give + a.use
      if (a.ext) {
        if (delta < 0) s.dropped -= delta // net overflow; may enter a container
        if (delta > 0) s.picked += delta // net pickup, even if multiple nearby piles
      }
      if (delta < 0) drops.set(tile(a.o),{i:a.i,n:-delta})
      if (delta > 0) {
        let found, count = 0
        const k = tile(a.o)
        for (let y=Math.max(-1,-a.o.y);y<=Math.min(1,49-a.o.y);y++) {
          for (let x=Math.max(-1,-a.o.x);x<=Math.min(1,49-a.o.x);x++) {
            const p = piles.get(k+y*50+x)
            if (p) { found = p; count++ }
          }
        }
        if (count===1) {
          found.loads += delta
          if (found.i!==a.i) found.rival.push([a.i,delta])
        }
      }
      if (a.ext && !b.ext) {
        s.inbound += b.e
        b.tag = Math.max(0,b.e-a.exported)
      } else if (!a.ext && b.ext) {
        s.outbound += b.e
        b.exported = b.e
      } else if (b.ext) b.exported = a.exported
      // First direct transfer back home only. Count no more than the part
      // that could not be local even if all non-tagged energy went first.
      if (!a.ext && a.tag) {
        const credited = Math.max(0, a.give-(a.e-a.tag)-a.gain)
        s.delivered += credited
        if (!b.ext) b.tag = Math.max(0,a.tag-credited-a.use+Math.min(0,delta))
      }
    }

    // Only credit a single depositor and a unique pickup origin. A pile
    // on a container, an ID change, or unexplained change breaks attribution.
    for (const [k,p] of piles) {
      const q = floor.get(k), d = drops.get(k)
      if (p.i<0 || stores.has(k) || (d && d.i!==p.i) || (q && q.id!==p.id)) continue
      const beforeDecay = p.e+(d?.n||0)-p.loads
      const loss = beforeDecay-(q?.e||0)
      if (beforeDecay<0 || loss!==Math.ceil(beforeDecay/C.ENERGY_DECAY)) continue
      const s = scores[p.i]
      if (rooms[Math.floor(k/2500)]!==homes[p.i]) {
        s.decay += loss
        for (const [i,n] of p.rival) {
          s.taken += n
          scores[i].poached += n
        }
      }
      if (q) q.i = p.i
    }
    for (const [k,q] of floor) {
      const d = drops.get(k)
      if (!piles.has(k) && d && !stores.has(k) &&
          (q.e===d.n || q.e===d.n-Math.ceil(d.n/C.ENERGY_DECAY))) q.i = d.i
      if (q.i>=0 && rooms[Math.floor(k/2500)]!==homes[q.i]) scores[q.i].ground += q.e
    }
    prev = live
    piles = floor
  }
  // Signed balance, NOT waste. Includes dropped stock, decay, construction,
  // deaths, unidentified transfers, and (negative) pickups from others.
  const snapshot = () => scores.map(s => ({...s,
    residual:s.harvested+s.outbound-s.inbound-s.transit}))
  return {step,snapshot}
}
module.exports={create}

'use strict'
// All prices are energy. A positive forecast is a hypothesis, not receipts.
// Compare maintaining a normal C7 trial line against a town with two 2-WORK
// drills, six 300-cost haulers, and four 300-cost upgraders.
function forecast(paid, delivered, age, distance) {
  const life = 1400, build = 3000, service = 20 * 1500
  // Price a single neutral source. Never annualize a startup trickle as
  // permanently poor revenue. Strong delivery is an argument to stay remote.
  const outside = Math.max(0, Math.min(5, Math.max(3.25, delivered / Math.max(1, age))) -
    Math.min(1900, paid) / life)
  // Two generations of four pioneers, one claim, one Spawn. Price the lost
  // remote margin during construction. No credit for carried or dropped stock.
  const startup = 15000 + 650 + 8 * 700 + Math.ceil(build * outside)
  const quality = Math.min(.88, 36 / Math.max(1, distance))
  const local = 8 * quality - (2 * 250 + 10 * 300) / life
  const gain = local - outside
  return {startup, outside, local, gain, service,
    breakEven: gain > 0 ? build + Math.ceil(startup / gain) : null,
    net: Math.floor(service * gain - startup)}
}
function book(name) {
  const all = Memory.colonyPolicy ||= {}
  return all[name] ||= {}
}
function unsafe(room) {
  return room.find(FIND_HOSTILE_CREEPS).length || room.find(FIND_HOSTILE_STRUCTURES).length
}
function allow(plan) {
  const now = Game.time, h = Game.rooms[plan.home], t = Game.rooms[plan.room], ctrl = t?.controller
  const b = book(plan.room), status = Memory.v13eStatus
  const pilot = Memory.v13e?.outposts?.rooms?.[plan.room]
  const result = (decision, reason) => {
    b.tick = now
    b.decision = decision
    b.reason = reason
    return decision === 'claim' || decision === 'support'
  }
  if (!h?.controller?.my || !status?.ok || status.tick !== now || status.paused ||
      status.wartime?.pause || status.wartime?.blockRemote || status.defense?.threats)
    return result('hold','parent')
  if (!ctrl) return result('hold','vision')
  if (!ctrl.my && (ctrl.owner || ctrl.reservation && ctrl.reservation.username !== h.controller.owner.username))
    return result('hold','foreign')
  if (unsafe(t)) b.waitUntil = now + 100
  if (now < b.waitUntil) return result('hold','danger')
  if (ctrl.my && t.find(FIND_MY_SPAWNS).length) return result('local','built')
  const stock = h.storage?.store.energy || 0
  const floor = Math.max(1800, plan.reserve || 0)
  if (h.energyCapacityAvailable < 700 || stock < floor) return result('hold','reserve')
  // No second GCL slot or new pilot receipt is required after claiming.
  if (ctrl.my) {
    b.owned ??= now
    if ((Memory.invest?.paid || 0) + 700 > 10000) return result('hold','limit')
    return result('support','finish')
  }
  const other = plan.otherRooms ?? 0
  const owned = Object.values(Game.rooms).filter(r=>r.controller?.my).length
  if (!Number.isInteger(other) || other<0 || !(Game.gcl.level > owned + other)) return result('hold','gcl')
  if (!(pilot?.pilotPaid > 0)) return result('remote','trial')
  b.trial ??= now
  if (pilot.blocked || !(pilot.delivered >= pilot.pilotPaid) || !(pilot.lastUnload <= now) ||
      now - pilot.lastUnload > 400) return result('remote','receipts')
  if (stock < floor + 700) return result('remote','startup')
  const sources = t.find(FIND_SOURCES)
  if (sources.length !== 2 || !Number.isInteger(plan.x) || !Number.isInteger(plan.y))
    return result('remote','layout')
  const distance = sources.reduce((n,o)=>n+o.pos.getRangeTo(plan.x,plan.y),0)
  const f = b.forecast = forecast(pilot.pilotPaid,pilot.delivered,now-b.trial,distance)
  if (!(f.net > 0)) return result('remote','payback')
  return result('claim','surplus')
}
// New 3-WORK miners can yield at most four extra energy per tick in total.
// Only value flow the upgraders can still use. Require observed conversion
// of energy to progress before allocating a full Extension and larger crew.
function extension(r,ready,lines) {
  const b = book(r.name), ctrl = r.controller, now = Game.time
  const x = b.extension ||= {}
  const vote = (reason,ok=false) => { x.reason=reason; return ok }
  if (!ctrl?.my || ctrl.level < 2 || r.energyCapacityAvailable >= 350) return vote('capacity')
  if (unsafe(r) || ctrl.ticksToDowngrade <= 1500) return vote('safety')
  if (r.find(FIND_MY_CONSTRUCTION_SITES).some(o=>o.structureType===STRUCTURE_EXTENSION)) return vote('finish',true)
  if (x.level !== ctrl.level || now - x.since >= 250) {
    x.rate = x.level === ctrl.level ? Math.max(0, (ctrl.progress - x.progress)/(now-x.since)) : null
    x.since=now; x.progress=ctrl.progress; x.level=ctrl.level
  }
  if (x.rate == null) return vote('sample')
  const count = job=>ready.filter(c=>c.memory.job===job&&c.ticksToLive>75).length
  if (lines.length!==2 || lines.some(l=>l.visiting) || count('drill')<2 || count('truck')<4)
    return vote('staff')
  const demand = Math.max(0, 2 * count('use') - x.rate)
  const quality = Math.min(.95,(x.rate+3500/1400)/8)
  x.net = Math.floor(1300 * Math.min(demand,4*quality)) - 3000 - 2*100 - 2*300
  return x.net > 0 ? vote('surplus',true) : vote('payback')
}
module.exports={allow,extension,forecast}

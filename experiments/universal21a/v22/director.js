'use strict'
// Colony-level budget. Uses only observations made by this player's code.
// Keep the same account across the F/E production managers and RCL changes.
const score = x => Math.min(100, Math.max(0, Math.round(x)))
function decide(o) {
  const {level, demand, net, load, active, sites, risk, stock, replace, gap, total, age} = o
  const minimum = Math.max(300, replace + 200)
  const axes = {
    economy: score(net / demand * 100),
    capacity: score(100 - load),
    territory: score(25 * sites + 15 * active),
    tech: total ? score(100 * (1 - gap / total)) : level >= 8 ? 100 : 0,
    military: score(risk * 40),
    resilience: score(100 * stock / minimum)
  }
  const crisis = o.safety
  const opening = level < 2 || age < 600
  const short = net < 2 || (replace > 0 && axes.resilience < 45 && net < 7)
  const busy = load > 84
  const canGrow = !short && !busy && !o.floor && !crisis
  const sprint = level < 8 && gap <= Math.max(500, net * 300) && net >= 8
  let mode = 'economy', reason = 'balance'
  if (crisis) {
    mode = crisis
    reason = {emergency:'attack', rebuild:'broken', recover:'downgrade', sprint:'unlock'}[mode]
  } else if (opening) { mode = 'bootstrap'; reason = 'opening' }
  else if (short || busy) { mode = 'conserve'; reason = short ? 'deficit' : 'busy' }
  else if (risk >= 2) { mode = 'defend'; reason = 'convoy' }
  else if (sprint) { mode = 'sprint'; reason = 'unlock' }
  else if (sites && canGrow && net >= 6) { mode = 'expand'; reason = 'surplus' }

  // Reserve enough production for local renewals. Retain the option to
  // scout and finish a working pair before authorizing new mining projects.
  const grow = !crisis && (opening || (canGrow && (!active || (sites > 0 && net >= 5)) && !sprint))
  const invest = grow && !opening && net >= 9 && load < 70 && o.externalNet >= 1 &&
    axes.resilience >= 40 && risk < 2
  const vault = level >= 5 && !crisis && net >= 8 && load < 76
  const work = opening ? o.baseWork : crisis ? o.baseWork :
    Math.max(10, Math.min(28, Math.ceil(net + (sprint ? 6 : 3))))
  // The military dispatcher uses this ceiling from the last completed tick.
  const army = crisis ? 0 : level === 1 ? 550 : opening ? 1650 :
    Math.min(2600, Math.max(750, Math.round(net * 135)) + (risk >= 2 ? 450 : 0))
  const buffer = crisis ? o.baseBuffer : Math.max(2000, minimum + (risk ? 4500 : 2400))
  return {mode, reason, axes, net, load, active, work, buffer, army, grow, invest, vault}
}

function run(sp, plan, d, before) {
  const now = Game.time, room = sp.room, m = d.metrics, home = room.name
  let h = Memory.v22History
  if (!h || h.home !== home || h.tick !== now - 1)
    h = Memory.v22History = {home, start:now, rows:[], busy:0, paid:0}
  h.tick = now
  // Charge every confirmed body once. The same Spawn can see multiple
  // successful intents in one tick but only one actual birth.
  const name = sp.spawning?.name
  if (name) {
    h.busy++
    if (name !== h.birth && Game.creeps[name]) {
      h.paid += Game.creeps[name].body.reduce((sum,p) => sum + BODYPART_COST[p.type], 0)
      h.birth = name
    }
  } else delete h.birth
  if ((now - h.start) % 250 === 0) {
    h.rows.push({tick:now, busy:h.busy, paid:h.paid})
    if (h.rows.length > 4) h.rows.shift()
  }
  const row = h.rows[0], age = now - h.start, span = Math.max(1, now - row.tick)
  const net = Math.round(100 * (m.home + m.inbound - (h.paid - row.paid) / span)) / 100
  const load = score(100 * (h.busy - row.busy) / span)
  const out = before.remote?.n
  const active = out?.active?.length || 0
  const sites = (out?.sites || []).filter(s => s.net > 0 && now - s.seen < 180 &&
    (s.state === 'active' || s.state === 'seen')).length
  const risk = (m.threats ? 3 : 0) + (m.route ? 2 : 0) + (m.nearby ? 1 : 0) +
    Number((out?.sites || []).some(s => s.state === 'danger' && now-s.seen < 120))
  const safety = ['emergency','rebuild','recover','sprint'].includes(d.mode) ? d.mode : null
  const state = decide({level:room.controller.level, demand:10 * Math.max(1,plan.coords[0].length),
    net, load, active, sites, risk, stock:m.stock, replace:m.replace, gap:m.gap,
    total:room.controller.progressTotal, age, safety, floor:Memory.v21i.j.floor,
    externalNet:m.remoteNet, baseWork:d.workCap, baseBuffer:d.buffer})
  const prev = Memory.v22
  state.since = age && prev?.mode === state.mode ? prev.since : now
  Memory.v22 = state
  if (!safety && state.mode !== 'bootstrap') {
    d.workCap = state.work
    d.buffer = room.storage?.my ? state.buffer : 0
  }
}
function approve(bids, policy) {
  return bids.filter(b => {
    if (b.bundle) return policy.invest
    if (b.reason === 'open') return policy.grow
    if (b.reason === 'scale' && b.d.capacity > 0) {
      if (policy.mode === 'conserve') return false
      return b.gain > (policy.load > 70 ? b.charge * .65 : 0)
    }
    return true
  })
}
module.exports = {decide, run, approve}

'use strict'
// Offline screening only. Inputs describe one surveyed corridor and the
// proposed second base. No Game, Memory, room requests or intent execution.
// Costs and lifetimes follow @screeps/common/lib/constants (engine 4.4.3).
const claimCost = 650, claimLife = 600, spawnCost = 15000
const nonnegative = n => Number.isFinite(n) && n >= 0
const count = n => Number.isInteger(n) && n >= 0
const level = points => nonnegative(points) ? 1 + Math.floor((points / 1e6) ** (1 / 2.4)) : null

function locate(name) {
  const m = /^([WE])(0|[1-9]\d*)([NS])(0|[1-9]\d*)$/.exec(name)
  if (!m) throw new TypeError('invalid room')
  const [, ew, x, ns, y] = m
  const a = x % 10, b = y % 10
  const core = a >= 4 && a <= 6 && b >= 4 && b <= 6
  return {x:ew === 'E' ? +x : -x-1, y:ns === 'N' ? +y : -y-1,
    kind: !a || !b ? 'highway' : !core ? 'ordinary' : a===5 && b===5 ? 'center' : 'keeper'}
}
function offset(home,east,north) {
  const r = locate(home), x = r.x + east, y = r.y + north
  return (x >= 0 ? 'E'+x : 'W'+(-x-1)) + (y >= 0 ? 'N'+y : 'S'+(-y-1))
}

// stepCount is the measured path from a spawn exit to claim range, including
// border steps. Travel ticks include the specific body's terrain and delay.
// buildRate is sustained net construction after worker renewal and local costs.
// The pioneers gather the Spawn's energy in place. Its cost appears once as
// build time. Parent capital is recovered only after the first Spawn finishes.
function economics(flight, budget, sources) {
  const {pioneers,escort,other,buildRate,delivered,upkeep,displaced,uptime,launchTicks} = budget
  if (![pioneers,escort,other,buildRate,delivered,upkeep,displaced,uptime].every(nonnegative) ||
      !count(launchTicks) || pioneers <= 0 || !buildRate || uptime > 1 || !count(sources)) return null
  const capital = claimCost + pioneers + escort + other
  const net = Math.min(sources * 10, delivered) * uptime - upkeep - displaced
  const buildTicks = Math.ceil(spawnCost / Math.min(buildRate, sources * 10))
  const payback = net > 0 ? launchTicks + flight.convoyTicks + buildTicks + Math.ceil(capital/net) : null
  return {capital, net, buildTicks, payback}
}

function evaluate({route,rooms,flight={},budget={},cpu={},gclPoints,owned}) {
  if (!Array.isArray(route) || route.length < 2 || !rooms) throw new TypeError('missing corridor')
  const target = route.at(-1), gcl = level(gclPoints)
  const blocked=[], survey=[], hold=[], transit=[]
  if (gcl === null || !count(owned)) survey.push('gcl')
  else if (gcl <= owned) blocked.push('no-gcl-slot')
  if (target === route[0]) blocked.push('home')
  let last = locate(route[0])
  for (const [i,name] of route.entries()) {
    if (!i) continue
    const p=locate(name), info=rooms[name] || {}, end=i===route.length-1
    if (Math.abs(last.x-p.x)+Math.abs(last.y-p.y)!==1) blocked.push('not-adjacent:'+name)
    last=p
    if (p.kind==='keeper'||info.keeper) blocked.push('keeper:'+name)
    if (info.closed || info.enemyTower) blocked.push('closed:'+name)
    if (info.owner==='other' || end && info.owner==='self') blocked.push('owned:'+name)
    if (!['none','self','other'].includes(info.owner)||info.fresh!==true) survey.push('intel:'+name)
    if (info.armed) hold.push('armed:'+name)
    if (!['none','self','other'].includes(info.reservation)) survey.push('reservation:'+name)
    if (info.reservation==='other') {
      if (end) blocked.push('reserved:'+name)
      else {
        transit.push(name)
        if (info.safePassage!==true) survey.push('transit:'+name)
      }
    }
    if (end) {
      if (p.kind!=='ordinary'||info.controller===false) blocked.push('non-colony')
      else if (info.controller!==true) survey.push('controller')
      if (!count(info.sources)) survey.push('sources')
      else if (info.sources!==2) blocked.push('not-two-sources')
    }
  }
  const {stepCount,claimTicks,convoyTicks} = flight
  const measured = flight.verified===true && [stepCount,claimTicks,convoyTicks].every(count) &&
    stepCount>=route.length-1 && claimTicks>=stepCount && convoyTicks>=claimTicks
  if (!measured) survey.push('path')
  else if (claimTicks+1>claimLife) blocked.push('claim-expired')
  if (!nonnegative(cpu.spare)||!nonnegative(cpu.additional)||cpu.additional===0) survey.push('cpu')
  else if (cpu.spare < cpu.additional) hold.push('cpu-short')
  if (!nonnegative(budget.capacity)) survey.push('capacity')
  else if (budget.capacity < claimCost) hold.push('claim-body')
  const finance = measured && rooms[target]?.sources===2 ? economics(flight,budget,2) : null
  if (!finance || !nonnegative(budget.liquid) || !nonnegative(budget.reserve) ||
      !nonnegative(budget.maxPayback)) survey.push('budget')
  else {
    if (budget.liquid-finance.capital < budget.reserve) hold.push('reserve')
    if (finance.payback===null) hold.push('nonpositive')
    else if (finance.payback>budget.maxPayback) hold.push('payback')
  }
  return {target,gcl,transit,blocked,survey,hold,finance,stepCount:measured?stepCount:null,
    status:blocked.length?'blocked':survey.length?'survey':hold.length?'hold':'candidate'}
}

// Public room-objects, shard3, 2026-12-26 UTC, one observation per room.
// Columns: east/north offset from home, observed UTC, RCL, source count,
// reservation present. No owner IDs. All six had controllers and no lairs.
// Reservation identity, remaining time, current ownership and walkability
// must be rechecked. A radius is not a traversable route.
function observations(home) {
  return [
    [1,2,'11:09:25',8,2,false], [2,1,'11:09:28',5,2,false], [2,2,'11:09:30',8,2,false],
    [-2,-1,'11:09:57',7,1,false], [-1,-2,'11:09:59',0,1,true], [-2,-2,'11:10:02',8,2,false]
  ].map(([east,north,utc,rcl,sources,reserved]) => ({
    room:home ? offset(home,east,north) : [east,north].join(','), utc, rcl, sources, reserved,
    freeDual:rcl===0 && !reserved && sources===2
  }))
}
if (require.main===module) console.table(observations(process.argv[2]))
module.exports={evaluate,level,observations,offset}

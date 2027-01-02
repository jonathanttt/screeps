'use strict'
// One cohort, one deadline, one existing sell order. Inputs are observations
// or forecasts. This module never issues intents or reads Game or Memory.
// All costs except explicit credits are in energy. Rates are per tick.
const levels = [0,200,45000,135000,405000,1215000]
const valid = n => Number.isFinite(n) && n >= 0
const ticks = (n, rate) => !n ? 0 : valid(rate) && rate > 0 ? Math.ceil(n / rate) : Infinity

// Return a conservative startup estimate. Treat the economics of an independently
// profitable colony separately so that a good expansion cannot justify a bad boost.
function colony(s, horizon) {
  if (!s || !(s.owned || s.claimable)) return null
  const level = s.owned ? s.rcl : 1
  if (!Number.isInteger(level) || level < 1 || level > 8) return null
  const progress = s.owned ? s.progress ?? 0 : 0
  if (!valid(progress) || (level < 6 && progress > levels[level])) return null
  const upgrade = level >= 6 ? 0 : levels.slice(level).reduce((a,b)=>a+b,0) - progress
  const extra = s.extraCost ?? (level >= 6 ? 0 : null)
  if (!valid(extra) || !valid(s.startDelay ?? 0) || !Number.isFinite(s.netPerTick ?? 0)) return null
  const ready = (s.startDelay ?? 0) + ticks(upgrade, s.upgradeRate)
  const outlay = upgrade + extra
  // netPerTick is incremental over the existing remote, after the startup
  // interval. A city already at level 6 is part of the baseline.
  const otherIncome = level >= 6 ? 0 : Math.max(0,horizon-ready) * (s.netPerTick ?? 0)
  return {upgrade,ready,outlay,otherIncome,shortfall:Math.max(0,outlay-otherIncome)}
}

function plan({home,parts,horizon,benefit,market,oxygen,south,deadline=horizon,delay=0}) {
  if (!Number.isSafeInteger(parts) || parts < 1 || !valid(horizon) || !valid(deadline) ||
      deadline > horizon || !valid(benefit) || !valid(delay) || !valid(home?.energyBudget)) {
    throw new TypeError('Expected HEAL part count, horizon, benefit and available project energy')
  }
  const amount = 30 * parts, boost = 20 * parts, city = colony(south,horizon)
  const rows = [{id:'wait',ok:true,net:0,cost:0}]
  function quote(id) {
    const reasons = []
    const make = id !== 'buyLO', buy = id !== 'mineL'
    const labs = Math.max(0,(make ? 3 : 1) - (home.labs ?? 0))
    if (!(home.rcl >= 6) || !Number.isInteger(labs) || labs > 3) reasons.push('home')
    const build = labs * 50000 + (buy && !home.terminal ? 100000 : 0) +
      (make && !home.extractor ? 5000 : 0)
    const built = ticks(build,home.buildRate)
    let fee=0, credits=0, conversion=0, setup=0, ore=0, arrival=0, charge=0
    if (buy) {
      const order = market?.[make ? 'L' : 'LO']
      if (!valid(order?.amount) || order.amount < amount || !valid(order.price) ||
          !valid(order.fee) || !valid(market.energyPerCredit) || !market.energyPerCredit ||
          !valid(order.delay ?? 1)) reasons.push('quote')
      else {
        fee=order.fee
        credits=amount * order.price
        conversion=credits * market.energyPerCredit
        if (!valid(market.credits) || credits > market.credits) reasons.push('credits')
        arrival=built + (order.delay ?? 1)
      }
    }
    function gather(source, name) {
      if (!valid(source?.amount) || source.amount < amount || !valid(source.cost) ||
          !valid(source.delay ?? 0) || !valid(source.rate) || !source.rate) {
        reasons.push(name)
        return 0
      }
      ore += source.cost
      return ticks(amount,source.rate) + (source.delay ?? 0)
    }
    if (!buy) {
      if (!city) reasons.push('ownership')
      else {
        const extractor = south.owned && south.rcl >= 6 && south.extractor ? 0 : 5000
        setup = city.outlay + extractor
        charge = city.shortfall + extractor
        arrival = city.ready + ticks(extractor,south.buildRate) + gather(south,'L')
      }
    }
    if (make) arrival = Math.max(arrival,built+gather(oxygen,'O'))
    const reaction = make ? (amount/5 - 1)*10 + 1 : 0
    const ready = arrival + reaction + delay + 1
    const energy = build + setup + ore + fee + boost
    if (!valid(ready) || ready > deadline) reasons.push('deadline')
    if (energy > home.energyBudget) reasons.push('budget')
    const cost = build + charge + ore + fee + boost + conversion
    const ok = !reasons.length
    const known = reasons.every(r=>r==='budget'||r==='credits'||r==='deadline')
    return {id,ok,reasons,build,setup,ore,fee,credits,boost,energy:known?energy:null,
      ready:known && valid(ready)?ready:null,cost:known?cost:null,net:ok?benefit-cost:null}
  }
  for (const id of ['buyLO','buyL','mineL']) rows.push(quote(id))
  const best=rows.reduce((a,b)=>b.ok && (b.net>a.net ||
    (b.net===a.net && b.net>0 && b.ready<a.ready)) ? b : a)
  return {choice:best.id,amount,benefit,city,rows}
}
module.exports={plan,colony}

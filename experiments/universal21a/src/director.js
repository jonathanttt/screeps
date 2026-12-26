'use strict'

// Policy only. Defense and wartime own emergency intents. Remote owns route
// selection, safe retreat, scouting and the individual investment checks.
const WINDOW = 500
const COOL = 300
const round = x => Math.round(x * 100) / 100
const active = c => !c.spawning && !(Array.isArray(Memory.v13eDefense?.allies) &&
  Memory.v13eDefense.allies.includes(c.owner?.username))
const armed = c => active(c) && c.body.some(p =>
  p.hits > 0 && (p.type === ATTACK || p.type === RANGED_ATTACK))

function risk(room, defense, out) {
  const threats = defense.status.threats || 0
  const visitors = room.find(FIND_HOSTILE_CREEPS).filter(c =>
    active(c) && !armed(c) && !defense.attackers?.includes(c) && !defense.status.support?.includes(c.id)).length
  const path = new Set(out.rooms?.[out.target]?.path || [])
  if (out.target) path.add(out.target)
  const neighbors = new Set(Object.values(Game.map.describeExits(room.name) || {}))
  let nearby = 0, route = 0
  for (const name of new Set([...neighbors, ...path])) {
    if (name === room.name || !Game.rooms[name]) continue
    const count = Game.rooms[name].find(FIND_HOSTILE_CREEPS).filter(armed).length
    if (neighbors.has(name)) nearby += count
    if (path.has(name)) route += count
  }
  return { threats, visitors, nearby, route, safe: room.controller.safeMode || 0 }
}

function workforce(crew, room) {
  let scouts=0, miners=0, trucks=0, work=0, replace=0, upkeep=0
  for (const c of crew) {
    const role = c.memory.role
    if (role === 'scout') scouts++
    if (c.memory.remote || c.room.name !== room.name) continue
    let cost=0, w=0, carry=0
    for (const p of c.body) {
      cost += BODYPART_COST[p.type]
      if (p.hits && p.type === WORK) w++
      if (p.hits && p.type === CARRY) carry++
    }
    upkeep += cost / CREEP_LIFE_TIME
    if (c.spawning) continue
    if (role === 'm' && w) miners++
    if (role === 'c' && carry) trucks++
    if (role === 'u' || role === 'w') work += w
    if (c.ticksToLive <= 145 && (role === 'm' || role === 'c')) replace += cost
  }
  return {scouts,miners,trucks,work,replace,upkeep}
}

// Source depletion approximates gross home mining. Ignore regeneration jumps
// and observation gaps. Outposts record actual unloading and spawn costs.
function observe(s, room, out, now, continuous) {
  if (!continuous || !s.window) {
    s.window = { start:now, mined:0, received:0, paid:0 }
    s.sources = {}
    s.delivered=out.delivered || 0
    s.spent=out.spent || 0
    delete s.last
    delete s.trial
  }
  const w=s.window, delivered=out.delivered || 0, spent=out.spent || 0
  for (const src of room.find(FIND_SOURCES)) {
    const n = src.energy
    w.mined += Math.max(0, (s.sources[src.id] ?? n) - n)
    s.sources[src.id] = n
  }
  w.received += Math.max(0, delivered - (s.delivered ?? delivered))
  w.paid += Math.max(0, spent - (s.spent ?? spent))
  s.delivered=delivered
  s.spent=spent
  const age=now-w.start
  // Blend with the last complete window. Never carry one route's loss into
  // another route or treat a scout's cost as an unproductive mine.
  const recent=s.last || {mined:0, received:0, paid:0}
  const ticks=age+(s.last ? WINDOW : 0)
  const home=(w.mined+recent.mined)/Math.max(1,ticks)
  const inbound=(w.received+recent.received)/Math.max(1,ticks)
  const netRemote=inbound-(w.paid+recent.paid)/Math.max(1,ticks)
  if (age >= WINDOW) {
    s.last=w
    s.window={start:now,mined:0,received:0,paid:0}
  }
  const info=out.rooms?.[out.target]
  if (!info || !(info.spent || info.delivered)) delete s.trial
  else {
    const revenue=info.delivered || 0, cost=info.spent || 0
    if (s.trial?.name !== out.target)
      s.trial={name:out.target,start:now,revenue,cost,loss:0}
    const t=s.trial
    if (now-t.start >= WINDOW) {
      t.loss = revenue-t.revenue > cost-t.cost ? 0 : t.loss+1
      Object.assign(t,{start:now,revenue,cost})
      if (t.loss >= 2) {
        t.until=now+COOL
        t.loss=0
      }
    }
  }
  return {home,inbound,netRemote,ticks}
}

function run(spawn, plan, crew, defense, war, before={}) {
  const room=spawn.room, ctrl=room.controller, now=Game.time, level=ctrl.level
  const v=Memory.v13e, out=v.outposts || {}
  if (!v.director || (v.director.room && v.director.room !== room.name)) v.director={}
  const s=v.director, continuous=s.tick===now-1
  const prior=(!before.room || before.room===room.name) ? before.rcl : 0
  const peak=s.peak=Math.max(s.peak||0,prior||0,level)
  const r=risk(room,defense,out)
  const f=workforce(crew,room)
  const income=observe(s,room,out,now,continuous)
  const net=income.home+income.netRemote-f.upkeep
  const storage=room.storage?.my && room.storage.isActive() ? room.storage : null
  const stock=(storage?.store[RESOURCE_ENERGY] || 0)+room.energyAvailable
  const base=Math.max(1,plan.coords[0].length)*10
  const gap=Math.max(0,(ctrl.progressTotal||0)-(ctrl.progress||0))
  const unsafe=r.threats>0 && !r.safe
  const stable=f.miners && f.trucks
  if (stable) s.established=true
  if (r.threats || war.pause) s.alarm=now
  if (r.route) s.routeAlarm=now
  const loss=s.trial?.until>now
  const bonus=income.ticks>=WINDOW && income.netRemote>=4 && net>base ? 5 : 0
  const normal=base+bonus
  // An ETA is known only when actual attackers are contained by safe mode.
  // Estimate a two-WORK mason at half duty plus birth, travel and first fill.
  const eta=r.threats ? r.safe : 0
  const towerCost=CONSTRUCTION_COST[STRUCTURE_TOWER]
  const ready=Math.ceil(gap/Math.max(1,f.work))+Math.ceil(towerCost/5)+120
  const unlock=(level===2 && !defense.status.towers || level===4 && defense.status.towers===1)
    && defense.enabled && room.energyCapacityAvailable>=550
  const free=stock-f.replace-300-(defense.status.deficit||0)
  const funded=free>=gap+towerCost+500
  const metrics={home:round(income.home),inbound:round(income.inbound),net:round(net),
    stock, ...r, eta,ready,gap,loss:s.trial?.loss||0,scouts:f.scouts,work:f.work,
    replace:f.replace, remoteNet:round(income.netRemote)}
  if (loss) metrics.loss=2
  s.room=room.name
  s.tick=now
  function choose(mode,reason,remote,workCap,buffer,priority) {
    if (s.mode!==mode) s.since=now
    s.mode=mode
    return {mode,reason,peak,remote,workCap,buffer:storage?buffer:0,priority,metrics}
  }
  if (unsafe || war.pause)
    return choose('emergency',unsafe?'attack':'clearance','recall',0,6000,['evacuate','defend','restart'])
  if (war.restart || war.blockRemote || (!stable && (s.established || peak>level)))
    return choose('rebuild',war.restart?'restart':'broken','hold',5,1500,['miner','hauler','restart'])
  if (peak>level)
    return choose('recover','downgrade','hold',normal+5,1500,['income','regain','repair'])
  if (r.threats && r.safe && unlock && stable && funded && gap<=5000 && ready<eta)
    return choose('sprint','window','hold',normal+5,1500,['defend','tech','activate'])
  const reserve=(reason,remote='hold') =>
    choose('reserve',reason,remote,Math.max(5,base-5),6000,['defend','income','reserve'])
  if (r.threats) return reserve('protected')
  if (now-s.alarm<COOL) return reserve('cooldown')
  if (r.route) return reserve('route')
  if (loss) return reserve('loss')
  if (storage && income.ticks>=WINDOW && net<0 && free<1500) s.cashUntil=now+COOL
  if (now<s.cashUntil && free<3000) return reserve('cash')
  // A neighboring fight is not a home attack. Keep scouting and allow
  // remote to select a different safe target even during route cooldown.
  if (r.nearby || now-s.routeAlarm<COOL) return reserve('watch','open')
  const candidate=out.rooms?.[out.target]
  if (stable && level>=2 && room.energyCapacityAvailable>=450 && candidate && !candidate.blocked &&
      candidate.source && now-candidate.seen<=100 && !(candidate.value<=0))
    return choose('expand',candidate.delivered?'profit':'trial','open',normal,3000,['income','invest','upgrade'])
  return choose('economy',out.target || f.scouts ? 'normal':'survey','open',normal,3000,['income','reserve','upgrade'])
}

module.exports={run}

// Single-room economy estimates. No server connection, dynamic code or randomness.
;(function (scope) {
  'use strict'
  const prices = [100, 50, 50, 80, 150, 10, 250, 600] // WORK CARRY MOVE ATTACK RANGED_ATTACK TOUGH HEAL CLAIM
  const roles = ['harvester', 'miner', 'carrier', 'upgrader', 'builder']
  const extLimit = [0, 0, 5, 10, 20, 30, 40, 50, 60]
  const rclCost = [0, 200, 45000, 135000, 405000, 1215000, 3645000, 10935000]
  const distance = [7, 9, 6, 1] // Steps to stand within action range.
  const maxBuffer = 2000

  function check(n, min, max, field) {
    if (!Number.isInteger(n) || n < min || n > max) throw Error(field + ' 超出範圍')
  }

  function specs(config) {
    check(config.ticks, 500, 20000, '模擬時間')
    if (![1, 2, 3, 8].includes(config.level)) throw Error('不支援這個開局等級')
    const definitions = {}
    for (const role of roles) {
      const {count, body} = config.roles[role]
      check(count, 0, 16, '職業人數')
      if (!Array.isArray(body) || body.length < 3 || body.length > 8) throw Error('身體格式無效')
      const [work, carry, move] = body
      if (count) {
        if (!move) throw Error(role + ' 至少需要 1 MOVE')
        if (role !== 'carrier' && !work) throw Error(role + ' 至少需要 1 WORK')
        if (role !== 'miner' && !carry) throw Error(role + ' 至少需要 1 CARRY')
      }
      let parts = 0, cost = 0
      for (let i = 0; i < body.length; i++) {
        check(body[i], 0, 50, '部件數量')
        parts += body[i]
        cost += body[i] * prices[i]
      }
      check(parts, count ? 1 : 0, 50, '身體部件總數')
      definitions[role] = {
        role, count, cost, work, move, size: 50 * carry, weight: parts - carry - move,
        time: parts * 3, lifetime: body[7] ? 600 : 1500, alive: 0
      }
    }
    check(config.near, 0, 8, '近礦人數')
    check(definitions.miner.count - config.near, 0, 8, '遠礦人數')
    return definitions
  }

  function simulate(config) {
    return run(config, true, 0)
  }

  function evaluate(config, goal) {
    if (goal === 'harvest' || goal === 'upgrade') return run(config, false, 0)
    if (goal !== 2 && goal !== 3) throw Error('不支援這個模擬目標')
    if (config.level >= goal) throw Error('目標 RCL 必須高於開局等級')
    return run(config, false, goal)
  }

  function run(config, replay, target) {
    const jobs = specs(config)
    const sources = [0, 1].map(() => ({
      energy: 3000, pile: 0, harvested: 0, assigned: 0, present: 0, regen: 0
    }))
    const frames = replay ? [] : null, milestones = replay ? [] : null
    // A drop belongs to a tile, not the room or the creep. Replacements use
    // vacant tiles without resetting any leftover energy on those tiles.
    const units = [], reserved = [0, 0]
    const slots = sources.map(() => Array.from({length:8}, () => ({
      occupied:false, amount:0, reserved:0
    })))
    // The two approach routes each reach three adjacent tiles by the spawn.
    const bins = [0,0,0,0,0,0]
    let level = config.level, progress = 0, extensions = extLimit[level], site = 0
    const capacity = () => 300 + extensions * (level === 8 ? 200 : level === 7 ? 100 : 50)
    let bank = capacity(), buffer = 0, tick = 0
    let harvested = 0, delivered = 0, loss = 0, passive = 0, upgrades = 0, build = 0, spent = 0
    let spawn = null, spawnLeft = 0, nextId = 1
    const mark = text => { if (replay) milestones.push({tick, text}) }

    function snapshot() {
      const values = {
        tick, harvested, delivered, upgrades, loss, build, spent, passive,
        level, progress, extensions, bank, capacity: capacity(), buffer,
        spawnRole: spawn ? spawn.role : null, spawnLeft,
        sources: sources.map(s => ({...s}))
      }
      const dots = units.map(u => ({
        id: u.id, role: u.job.role, ttl: u.ttl, route: u.route,
        position: u.step / distance[u.route], load: u.load
      }))
      frames.push({...values, units: dots})
      return values
    }

    // One spawn. Prefer the most underfilled role among affordable bodies.
    function order() {
      if (!spawn) {
        for (const key of roles) {
          const job = jobs[key]
          if (job.alive >= job.count || job.cost > Math.max(300, bank)) continue
          if (!spawn || job.alive * spawn.count < spawn.alive * job.count) spawn = job
        }
        // Save up to 300 even if a cheaper unit can spawn right now.
        if (spawn && spawn.cost > bank) spawn = null
        if (spawn) spawnLeft = spawn.time
      }
    }

    function produce() {
      // Spawn and transfers were ordered against the bank at tick start.
      if (spawn && spawnLeft === spawn.time) {
        spent += spawn.cost
        bank -= spawn.cost
      }
      if (bank < 300) { bank++; passive++ }
      if (!spawn || --spawnLeft > 0) return
      let route = 3, slot = -1
      if (spawn.role === 'miner') {
        route = sources[0].assigned < config.near ? 0 : 1
        sources[route].assigned++
        slot = slots[route].findIndex(p => !p.occupied)
        slots[route][slot].occupied = true
      } else if (spawn.role === 'harvester') route = 0
      else if (spawn.role === 'upgrader') route = 2
      units.push({
        id: nextId++, job: spawn, step: 0, route, slot, ttl: spawn.lifetime,
        fatigue: 0, load: 0, returning: false
      })
      if (nextId === 2) mark('第一隻 Creep 出生')
      spawn.alive++
      spawn = null
    }

    function move(u, step) {
      if (u.fatigue > 0) return
      u.step += step
      u.fatigue += 2 * (u.job.weight + Math.ceil(u.load / 50))
    }

    function mine(s, wanted) {
      const amount = Math.min(wanted, s.energy)
      if (amount > 0) {
        if (!harvested) mark('首次採集能源')
        if (!s.regen) s.regen = 300
        s.energy -= amount
        s.harvested += amount
        harvested += amount
      }
      return amount
    }

    function deliver(u) {
      // Transfer to an adjacent Spawn OR drop on this tile, never both.
      if (u.step > 1) return move(u, -1)
      const deposit = Math.min(capacity() - bank, u.load)
      const extra = deposit ? 0 : Math.min(maxBuffer - buffer, u.load)
      bank += deposit
      buffer += extra
      bins[u.route * 3 + u.id % 3] += extra
      u.load -= deposit + extra
      if (!delivered && deposit + extra) mark('首批能源送回基地')
      delivered += deposit + extra
      if (!u.load) {
        u.returning = false
        if (u.job.role === 'carrier') {
          u.previous = u.route
          u.route = 3
          u.step = 0
        }
      }
    }

    function bestPile(route) {
      let best = 0, index = -1
      const field = slots[route]
      for (let i = 0; i < field.length; i++) {
        const n = field[i].amount - field[i].reserved
        if (n > best) { best = n; index = i }
      }
      return index
    }

    function pickup(route, slot, size) {
      const pile = slots[route][slot]
      const n = Math.min(size, pile.amount)
      pile.amount -= n
      sources[route].pile -= n
      return n
    }

    function transport(u) {
      if (u.returning) return deliver(u)
      if (u.route === 3) {
        let best = 0
        for (let i = 0; i < 2; i++) {
          const pickup = Math.min(u.job.size, sources[i].pile - reserved[i])
          const score = pickup / distance[i]
          if (score > best) {
            const slot = bestPile(i)
            if (slot >= 0) { u.slot = slot; u.route = i; best = score }
          }
        }
        if (!best) return
        reserved[u.route] += u.job.size
        slots[u.route][u.slot].reserved += u.job.size
        // A returning carrier starts beside the spawn, on its previous side.
        if (u.previous === u.route) u.step = 1
      }
      // A carrier can pick up from the tile next to the miner. Three mining
      // positions face the spawn, the remaining positions require a detour.
      if (u.step < distance[u.route] - (u.slot < 3 ? 1 : 0)) return move(u, 1)
      u.load = pickup(u.route, u.slot, u.job.size)
      reserved[u.route] -= u.job.size
      slots[u.route][u.slot].reserved -= u.job.size
      u.returning = true
    }

    function collect(u) {
      if (!buffer) return
      let best = 0
      for (let i = 1; i < bins.length; i++) if (bins[i] > bins[best]) best = i
      u.load = Math.min(bins[best], u.job.size)
      bins[best] -= u.load
      buffer -= u.load
    }

    function upgrade(u) {
      if (u.load === 0) {
        if (u.step > 0) return move(u, -1)
        return collect(u)
      }
      if (u.step < distance[2]) return move(u, 1)
      const n = Math.min(u.load, u.job.work, level === 8 ? 15 - thisTickUpgrade : Infinity)
      u.load -= n
      upgrades += n
      thisTickUpgrade += n
      if (level < 8) {
        progress += n
        if (progress >= rclCost[level]) {
          progress -= rclCost[level]
          level++
          if (replay) mark('升至 RCL ' + level)
        }
      }
    }

    function construct(u) {
      if (extensions >= extLimit[level]) return
      if (!u.load) {
        return collect(u)
      }
      const n = Math.min(3000 - site, 5 * u.job.work, u.load)
      build += n
      site += n
      u.load -= n
      if (site === 3000) {
        site = 0
        extensions++
        if (replay) mark('完成第 ' + extensions + ' 座 Extension')
      }
    }

    let thisTickUpgrade, nearSlots
    function act(u) {
      const s = sources[u.route]
      switch (u.job.role) {
        case 'miner':
          if (u.step < distance[u.route]) {
            move(u, 1)
            if (u.step === distance[u.route]) s.present++
          } else {
            const amount = mine(s, u.job.work * 2)
            slots[u.route][u.slot].amount += amount
            s.pile += amount
          }
          break
        case 'harvester':
          if (u.returning) return deliver(u)
          if (u.step < distance[0]) return move(u, 1)
          // Harvesters can clear a full load of dropped energy in one action.
          const slot = bestPile(0)
          if (slot >= 0 && (slots[0][slot].amount >= u.job.size - u.load || !nearSlots || !s.energy)) {
            u.load += pickup(0, slot, u.job.size - u.load)
          } else if (nearSlots > 0) {
            nearSlots--
            u.load += mine(s, Math.min(u.job.work * 2, u.job.size - u.load))
          }
          if (u.load === u.job.size || (u.load && !s.energy)) u.returning = true
          break
        case 'carrier': return transport(u)
        case 'builder': return construct(u)
        case 'upgrader': return upgrade(u)
      }
    }

    function expire(u) {
      loss += u.load
      u.job.alive--
      if (u.job.role === 'miner') {
        sources[u.route].assigned--
        slots[u.route][u.slot].occupied = false
        if (u.step === distance[u.route]) sources[u.route].present--
      } else if (u.job.role === 'carrier' && u.route < 2 && !u.returning) {
        reserved[u.route] -= u.job.size
        slots[u.route][u.slot].reserved -= u.job.size
      }
    }

    let totals = replay ? snapshot() : null
    for (tick = 1; tick <= config.ticks; tick++) {
      order()
      thisTickUpgrade = 0
      nearSlots = 8 - sources[0].present
      // Rotate action order to share the buffer fairly when demand exceeds supply.
      const count = units.length
      for (let i = 0; i < count; i++) {
        const u = units[(tick + i) % count]
        act(u)
        u.fatigue = Math.max(0, u.fatigue - u.job.move * 2)
      }
      for (let i = count - 1; i >= 0; i--) {
        if (--units[i].ttl === 0) {
          expire(units[i])
          units.splice(i, 1)
        }
      }
      // Each nonempty tile loses ceil(energy / 1000) independently.
      for (let i = 0; i < sources.length; i++) {
        const s = sources[i]
        for (const p of slots[i]) {
          if (!p.amount) continue
          const decay = Math.ceil(p.amount / 1000)
          p.amount -= decay
          s.pile -= decay
          loss += decay
        }
        if (s.regen && --s.regen === 0) s.energy = 3000
      }
      for (let i = 0; i < bins.length; i++) {
        const decay = Math.ceil(bins[i] / 1000)
        bins[i] -= decay
        buffer -= decay
        loss += decay
      }
      produce()
      // Score the entire winning tick even when it falls between replay samples.
      if (level === target) return {hit: tick, upgrades, harvested, level}
      if (replay && (tick % 5 === 0 || tick === config.ticks)) totals = snapshot()
    }
    if (!replay) return {hit: null, upgrades, harvested, level}
    return {frames, milestones, totals}
  }

  const api = {simulate, evaluate}
  if (typeof module === 'object' && module.exports) module.exports = api
  else scope.Economy = api
})(globalThis)

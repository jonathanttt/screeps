'use strict'
// node engine.cjs ./dist 2500 30711 handover
// node engine.cjs ./dist-expansion 1800 30712 expansion
// node engine.cjs ./dist-expansion 2500 30713 single
// The single and expansion scenarios are entirely synthetic. Only handover
// loads the historical deployment and snapshot from the local lab.
// Local official engine only. The live Steam directory is never used.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
if (!process.execArgv.includes('--no-node-snapshot')) {
  const r = require('node:child_process').spawnSync(
    process.execPath,
    ['--no-node-snapshot', __filename, ...process.argv.slice(2)],
    { stdio: 'inherit', windowsHide: true },
  )
  if (r.error) throw r.error
  process.exit(r.status ?? 1)
}
const [source, steps = '2500', listen = '30711', mode = 'handover'] = process.argv.slice(2)
const count = Number(steps),
  port = Number(listen)
const handover = mode === 'handover'
const single = mode === 'single'
assert(handover || single || mode === 'expansion')
assert(Number.isSafeInteger(count) && count >= (handover ? 81 : 1) && count <= 100000)
assert(Number.isInteger(port) && port > 1024 && port < 65536)
const input = path.resolve(source)
const read = (name) => fs.readFileSync(name, 'utf8')
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')
const modules = Object.fromEntries(
  fs
    .readdirSync(input)
    .filter((n) => n.endsWith('.js'))
    .sort()
    .map((n) => [n.slice(0, -3), read(path.join(input, n))]),
)
assert(modules.main)
const fixture = handover && JSON.parse(read(path.join(__dirname, 'handover.local.json')))
const original = handover && read(path.resolve(__dirname, fixture.previousMain))
const rooms = handover ? fixture.rooms : ['E21N22', 'E22N22', 'E21N23']
const [home, safe, rival] = rooms
const spawn = handover ? fixture.spawn : [36, 23]
const localMines = single
  ? [[26, 19]]
  : [
      [32, 22],
      [37, 19],
    ]
const { ScreepsServer, TerrainMatrix } = require('screeps-server-mockup')
const root = path.join(__dirname, 'engine-checks')
fs.mkdirSync(root, { recursive: true })
const dir = fs.mkdtempSync(path.join(root, mode + '-'))
const file = (name) => path.join(dir, name)
const write = (name, obj) => fs.writeFileSync(file(name), JSON.stringify(obj, null, 2))
write('tested-code.json', modules)
// Provide the shard label absent in this mock. No changes to bot code, game
// constants, game objects or actions in the player VM.
fs.writeFileSync(
  file('shard.cjs'),
  "module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;config.engine.on('playerSandbox',sandbox=>sandbox.run(\"Game.shard.name='shard3';\"))}}",
)
write('runner.json', { mods: [file('shard.cjs')], bots: {} })
process.env.STORAGE_HOST = '127.0.0.1'
const server = new ScreepsServer({ port, path: dir, logdir: file('logs'), modfile: file('mods.json') })
const start = server.startProcess.bind(server)
server.startProcess = (name, library, env) =>
  start(name, library, {
    ...env,
    RUNNER_THREADS: '1',
    STORAGE_HOST: '127.0.0.1',
    MODFILE: name === 'engine_runner' ? file('runner.json') : server.opts.modfile,
  })
const C = server.constants
const first = {},
  stats = {
    mines: [0, 0],
    born: 0,
    homeHarvest: 0,
    remoteHarvest: 0,
    remoteReturned: 0,
    remoteDelivered: 0,
    remoteBaseDelivery: 0,
    baseDelivery: 0,
    upgrade: 0,
    build: 0,
    reservedTicks: 0,
    maxCpu: 0,
  }
const result = {
  mode,
  rooms,
  home,
  safe,
  rival,
  spawn,
  shard: 'shard3',
  count,
  port,
  cpu: 20,
  engine: require('@screeps/engine/package.json').version,
  screeps: require('screeps').version,
  original: handover ? sha(original) : null,
  modules: Object.fromEntries(Object.entries(modules).map(([name, code]) => [name, sha(code)])),
  stats,
  first,
  spawns: [],
  visits: {},
  errors: [],
  frames: [],
}
let tick = 0
const mark = (k) => {
  first[k] ??= tick
}
const fail = (e) => {
  const message = String(e?.stack || e)
  result.errors.push({ tick, message })
  write('failed.json', result)
  console.error('FAILED', dir, tick, message)
  server.stop()
  process.exit(1)
}
const timeout = setTimeout(() => fail(Error('No progress for 90 seconds')), 90000)
server.on('error', fail)

function sealed() {
  const m = new TerrainMatrix()
  for (let i = 0; i < 50; i++) for (const b of [0, 49]) m.set(i, b, 'wall').set(b, i, 'wall')
  return m
}
const edge = (index, i, opposite = false) => {
  const lo = opposite ? 49 : 0,
    hi = 49 - lo
  return [
    [hi, i],
    [i, lo],
    [lo, i],
    [i, hi],
  ][index - 1]
}
async function makeMap(w, db) {
  const terminal = { hits: C.TERMINAL_NODE_HITS, hitsMax: C.TERMINAL_NODE_HITS, active: true }
  const source = { energy: 3000, energyCapacity: 3000 }
  const neutral = { energy: 1500, energyCapacity: 1500 }
  const attrs = {
    source,
    controller: { level: 0 },
    mineral: { mineralType: 'O', mineralAmount: 35000, density: 2 },
    constructedWall: { hitsMax: 0, newbieWall: true },
    terminalNode: terminal,
  }
  const homeMap = handover ? TerrainMatrix.unserialize(fixture.terrain) : sealed()
  if (!handover) {
    for (let i = 15; i <= 35; i++) homeMap.set(49, i, 'plain').set(i, 0, 'plain')
    for (let i = 5; i < 40; i++) homeMap.set(10, i, 'wall').set(20, i, 'swamp')
    for (const [x, y] of [...localMines, [36, 28]]) homeMap.set(x, y, 'wall')
  }
  await w.addRoom(home)
  await w.setTerrain(home, homeMap)
  if (handover) {
    for (const { type, x, y } of fixture.sites) await w.addRoomObject(home, type, x, y, attrs[type])
  } else {
    for (const [x, y] of localMines) await w.addRoomObject(home, 'source', x, y, source)
    await w.addRoomObject(home, 'controller', 36, 28, attrs.controller)
    await w.addRoomObject(home, 'terminalNode', 24, 42, terminal)
  }
  // Neighbor rooms are synthetic, with matching exits. The controller north of
  // the home is owned, not merely reserved. A scout can see it, workers may not enter.
  const rivalUser = await db.users.insert({
    username: 'OtherColony',
    cpu: 20,
    cpuAvailable: 10000,
    gcl: 1,
    active: 0,
  })
  for (let i = 1; i < rooms.length; i++) {
    const name = rooms[i],
      m = sealed()
    for (let k = 1; k < 49; k++) m.set(...edge(i, k, true), homeMap.get(...edge(i, k)))
    const [a, b, controller] = [
      [
        [8, 22],
        [11, 29],
        [12, 25],
      ],
      [
        [28, 40],
        [18, 37],
        [24, 41],
      ],
      [
        [42, 23],
        [40, 33],
        [41, 26],
      ],
      [
        [30, 9],
        [20, 8],
        [25, 11],
      ],
    ][i - 1]
    for (const p of [a, b, controller]) m.set(...p, 'wall')
    await w.addRoom(name)
    await w.setTerrain(name, m)
    for (const p of [a, b])
      await w.addRoomObject(name, 'source', ...p, name === rival ? source : neutral)
    await w.addRoomObject(
      name,
      'controller',
      ...controller,
      name === rival
        ? { user: rivalUser._id, level: 3, progress: 0, downgradeTime: 100000 }
        : attrs.controller,
    )
    // Keep public side rooms active after inter-room handoff in the mock driver.
    await w.addRoomObject(name, 'terminalNode', 23, 43, terminal)
  }
  return rivalUser._id
}
async function run() {
  const w = server.world
  await w.reset()
  const { env, db, pubsub } = server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS)
  const opponent = await makeMap(w, db)
  const bot = await w.addBot({
    username: 'LocalTest',
    room: home,
    x: spawn[0],
    y: spawn[1],
    cpu: 20,
    modules: handover ? { main: original } : modules,
  })
  if (!handover && !single) {
    await db['rooms.objects'].update(
      { room: home, type: 'controller' },
      { $set: { level: 3, downgradeTime: 20000 } },
    )
    for (const [x, y] of [
      [33, 25],
      [34, 25],
      [35, 25],
      [37, 25],
      [38, 25],
      [33, 21],
      [34, 21],
      [35, 21],
      [37, 21],
      [38, 21],
    ]) {
      await w.addRoomObject(home, 'extension', x, y, {
        user: bot.id,
        hits: C.EXTENSION_HITS,
        hitsMax: C.EXTENSION_HITS,
        store: { energy: 50 },
        storeCapacityResource: { energy: 50 },
        notifyWhenAttacked: true,
      })
    }
  }
  const key = env.keys.MEMORY + bot.id
  await env.set(key, JSON.stringify({ sentinel: 123 }))
  const mineIds = (await w.roomObjects(home)).filter((o) => o.type === 'source').map((o) => o._id)
  let error
  await pubsub.subscribe('user:' + bot.id + '/console', (raw) => {
    const msg = JSON.parse(raw)
    fs.appendFileSync(file('console.jsonl'), JSON.stringify({ tick, ...msg }) + '\n')
    if (msg.error) error = msg.error
  })
  if (single) {
    assert.equal(mineIds.length, 1)
    stats.mines = [0]
    const [x, y] = localMines[0]
    assert(Math.max(Math.abs(spawn[0] - x), Math.abs(spawn[1] - y)) >= 8)
  }
  const seen = new Set(),
    previous = new Map(),
    imported = new Map(),
    assigned = new Set()
  let mem, objects, legacy
  await server.start()
  for (tick = 1; tick <= count; tick++) {
    if (handover && tick === 81) {
      legacy = objects.filter((o) => o.type === 'creep' && o.user === bot.id).map((o) => o._id)
      assert(legacy.length, 'Old release had no units to hand over')
      result.handover = { tick, legacy: legacy.length, from: mem.v13eStatus.version }
      await db['users.code'].update({ user: bot.id }, { $set: { modules, timestamp: Date.now() } })
    }
    await server.tick()
    timeout.refresh()
    if (error) throw Error(error)
    const [all, raw, logs] = await Promise.all([
      db['rooms.objects'].find({}),
      env.get(key),
      Promise.all(rooms.map((name) => env.hget(env.keys.ROOM_EVENT_LOG, name))),
    ])
    objects = all
    mem = JSON.parse(raw)
    assert.equal(mem.sentinel, 123, 'Unrelated Memory overwritten')
    const status = mem.v13eStatus
    assert.equal(status?.tick, tick, 'V13 status missing or stale')
    assert.equal(status.ok, true, status.error || 'Bot paused or blocked')
    assert(status.version, 'No version')
    stats.version = status.version
    stats.maxCpu = Math.max(stats.maxCpu, status.cpu || 0)
    stats.roles = status.roles
    stats.remote = mem.v13e?.remoteStatus
    const base = all.filter((o) => o.room === home)
    const ctrl = base.find((o) => o.type === 'controller'),
      sp = base.find((o) => o.type === 'spawn')
    assert(sp && ctrl && ctrl.user === bot.id, 'Home ownership lost')
    assert.equal(all.find((o) => o.type === 'controller' && o.room === rival)?.user, opponent)
    const creeps = all.filter((o) => o.type === 'creep' && o.user === bot.id)
    if (handover && tick === 81) {
      result.handover.to = status.version
      result.handover.retained = creeps.filter(
        (o) => legacy.includes(o._id) && mem.creeps[o.name]?.v13e,
      ).length
      assert.equal(result.handover.retained, legacy.length, 'Legacy crew not retained')
      if (original !== modules.main)
        assert.notEqual(result.handover.from, status.version, 'New version inactive')
      mark('handover')
    }
    const extensions = base.filter((o) => o.type === 'extension')
    if (ctrl.level > 1) mark('rcl' + ctrl.level)
    if (extensions.length) mark('extension')
    if (base.some((o) => o.type === 'road')) mark('road')
    for (const c of creeps) {
      const unit = mem.creeps[c.name] || {}
      if (!seen.has(c._id)) {
        seen.add(c._id)
        stats.born++
        const body = c.body.map((p) => p.type)
        result.spawns.push({ tick, name: c.name, body, role: unit.role, remote: !!unit.remote })
        assert(!body.some((x) => x === 'attack' || x === 'ranged_attack'))
        mark('spawn')
        if (unit.remote) mark('spawn_' + unit.role)
      }
      if (unit.remote) assigned.add(c._id)
      if (!c.spawning) mark('ready')
      const prior = previous.get(c.name)
      if (c.room !== home) {
        assert(unit.remote, 'Home unit crossed border ' + c.name)
        mark('cross')
        const visit = (result.visits[c.room] ??= {})
        visit[unit.role] ??= tick
        if (c.room === rival) assert.equal(unit.role, 'scout', 'Worker entered occupied room')
        if (unit.role === 'scout') mark('scout')
      } else if (prior && prior.room !== home && prior.energy > 0) {
        const returned = Math.min(prior.energy, c.store.energy || 0)
        stats.remoteReturned += returned
        imported.set(c._id, returned)
        if (returned) mark('remoteReturned')
      }
      previous.set(c.name, { room: c.room, energy: c.store.energy || 0 })
    }
    for (const c of all.filter((o) => o.type === 'controller' && o.room !== home)) {
      assert.notEqual(c.user, bot.id, 'Claimed foreign controller')
      if (c.reservation?.user === bot.id) {
        assert.notEqual(c.room, rival)
        mark('reserved')
        stats.reservedTicks++
      }
    }
    for (const [j, rawEvents] of logs.entries())
      for (const { event, data, objectId } of JSON.parse(rawEvents || '[]')) {
        if (event === C.EVENT_HARVEST && seen.has(objectId)) {
          if (j === 0) {
            const n = mineIds.indexOf(data.targetId)
            assert(n >= 0)
            stats.mines[n] += data.amount
            stats.homeHarvest += data.amount
            mark('mine' + n)
            if (legacy?.includes(objectId)) mark('legacyHarvest')
          } else {
            assert.notEqual(rooms[j], rival)
            assert(assigned.has(objectId))
            stats.remoteHarvest += data.amount
            mark('remoteHarvest')
          }
        }
        if (
          event === C.EVENT_TRANSFER &&
          j === 0 &&
          data.resourceType === 'energy' &&
          seen.has(objectId)
        ) {
          const baseTarget = sp._id === data.targetId || extensions.some((o) => o._id === data.targetId)
          if (baseTarget) {
            stats.baseDelivery += data.amount
            mark('baseDelivery')
          }
          const cargo = imported.get(objectId) || 0
          if (cargo > 0) {
            const amount = Math.min(cargo, data.amount)
            imported.set(objectId, cargo - amount)
            stats.remoteDelivered += amount
            if (baseTarget) stats.remoteBaseDelivery += amount
            mark('remoteDelivered')
          }
        }
        if (event === C.EVENT_UPGRADE_CONTROLLER && j === 0) {
          stats.upgrade += data.amount
          mark('upgrade')
        }
        if (event === C.EVENT_BUILD && j === 0) {
          stats.build += data.amount
          mark('build')
        }
      }
    Object.assign(stats, {
      tick,
      rcl: ctrl.level,
      progress: ctrl.progress,
      bank: sp.store.energy,
      alive: creeps.filter((c) => !c.spawning).length,
      extensions: extensions.length,
      extensionEnergy: extensions.reduce((n, o) => n + (o.store.energy || 0), 0),
      roads: base.filter((o) => o.type === 'road').length,
    })
    if (tick === count || tick % 25 === 0 || Object.values(first).includes(tick)) {
      result.frames.push({
        ...stats,
        mines: [...stats.mines],
        units: creeps.map((c) => [
          c.name,
          c.room,
          c.x,
          c.y,
          c.spawning ? 'spawning' : c.store.energy || 0,
        ]),
      })
      if (tick === 1 || tick === 81 || tick % 100 === 0 || tick === count) {
        console.log('T' + tick, JSON.stringify(stats))
        write('memory.json', mem)
        write('progress.json', {
          tick,
          stats,
          first,
          visits: result.visits,
          frame: result.frames.at(-1),
        })
      }
    }
  }
  assert.equal(+(await w.gameTime), count + 1)
  assert(first.spawn, 'No V13 creep spawned')
  assert.equal((await bot.gcl) - 1, stats.upgrade, 'GCL / upgrade event mismatch')
  const harvested = (r) =>
    objects
      .filter((o) => o.type === 'source' && r(o.room))
      .reduce((n, o) => n + (o.invaderHarvested || 0), 0)
  assert.equal(
    harvested((r) => r === home),
    stats.homeHarvest,
  )
  assert.equal(
    harvested((r) => r !== home),
    stats.remoteHarvest,
  )
  if (error) throw Error(error)
  write('objects.json', objects)
  write('result.json', result)
  console.log('Verified', file('result.json'), JSON.stringify(first))
  server.stop()
  process.exit(0)
}
console.log('Starting', dir, JSON.stringify({ home, port, count, modules: result.modules }))
run().catch(fail)

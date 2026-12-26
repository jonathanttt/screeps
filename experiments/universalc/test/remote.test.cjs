'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
Object.assign(global, require('@screeps/common/lib/constants'))
const { run } = require('../src/remote.js')
const home = 'E21N22',
  dest = 'E22N22'
class Position {
  constructor(x, y, roomName) {
    Object.assign(this, { x, y, roomName })
  }
  getRangeTo(o) {
    const p = o.pos || o
    if (this.roomName !== p.roomName) return Infinity
    return Math.max(Math.abs(p.x - this.x), Math.abs(p.y - this.y))
  }
  isEqualTo(p) {
    return this.getRangeTo(p) === 0
  }
  isNearTo(p) {
    return this.getRangeTo(p) <= 1
  }
  inRangeTo(p, r) {
    return this.getRangeTo(p) <= r
  }
  findClosestByPath(options) {
    return options[0]
  }
}
global.RoomPosition = Position
class Mask {
  constructor() {
    this.costs = {}
  }
  get(x, y) {
    return this.costs[50 * y + x] || 0
  }
  set(x, y, n) {
    this.costs[50 * y + x] = n
  }
}

function fixture() {
  global.CREEP_SPAWN_TIME = 3
  const spot = (x, y, name = dest) => new Position(x, y, name)
  const src = { id: 'source', pos: spot(8, 23), energy: 1500 }
  const ctrl = { pos: spot(16, 23), id: 'ctrl' }
  const objects = { [FIND_SOURCES]: [src], [FIND_EXIT_LEFT]: [spot(0, 22)] }
  const remote = { name: dest, controller: ctrl, find: (kind) => objects[kind] || [] }
  const exits = { [FIND_EXIT_RIGHT]: [spot(49, 22, home)] }
  const room = {
    name: home,
    controller: { pos: spot(28, 24, home), level: 3, my: true },
    find: (kind) => exits[kind] || [],
    energyAvailable: 800,
    energyCapacityAvailable: 800,
  }
  const moves = [],
    orders = [],
    acts = []
  global.Game = {
    time: 100,
    creeps: {},
    rooms: { [home]: room },
    getObjectById: (id) => (id === src.id ? src : null),
    map: {
      describeExits: (n) => (n === home ? { [RIGHT]: dest } : { [LEFT]: home }),
      getRoomStatus: () => ({ status: 'normal' }),
    },
  }
  global.Memory = { v13e: {} }
  global.PathFinder = {
    CostMatrix: Mask,
    search: (start, goal, opt) => {
      assert.equal(opt.maxRooms, 2)
      assert.equal(opt.roomCallback('E24N23'), false)
      return { path: [spot(49, 22, home), spot(0, 22), spot(goal.pos.x - 1, goal.pos.y)], cost: 21 }
    },
  }
  const store = (energy) => ({ energy, getFreeCapacity: () => 300 - energy })
  const sp = {
    room,
    pos: spot(36, 22, home),
    owner: { username: 'self' },
    store: store(300),
    spawnCreep(body, name, options) {
      orders.push({ body, name, memory: options.memory })
      return OK
    },
  }
  function creep(role, area = room, p = spot(42, 23, home), energy = 0) {
    const out = ['rm', 'rc', 'rv', 'scout'].includes(role)
    return {
      my: true,
      room: area,
      pos: p,
      store: store(energy),
      memory: { role, remote: out, v13e: true, target: dest },
      ticksToLive: 1300,
      getActiveBodyparts: (t) => (t === WORK ? 5 : 6),
      moveTo(where, opts) {
        assert.equal(opts.maxRooms, 1)
        assert.equal(where.roomName, this.room.name)
        const mask = opts.costCallback(this.room.name, new Mask())
        assert.equal(mask.get(23, 49), 255)
        moves.push([where.x, where.y])
        return OK
      },
      reserveController() {
        acts.push('reserve')
        return OK
      },
      harvest() {
        acts.push('mine')
      },
      transfer() {
        acts.push('transfer')
        return OK
      },
    }
  }
  const crew = ['m', 'm', 'c', 'c', 'u'].map((r) => creep(r))
  const P = {
    coords: [
      [
        [2, 3],
        [4, 5],
      ],
    ],
  }
  return {
    sp,
    remote,
    crew,
    creep,
    P,
    objects,
    exits,
    moves,
    orders,
    acts,
    spot,
    tick() {
      Game.time++
      run(sp, P, crew)
      return Memory.v13e.remoteStatus
    },
    visible() {
      Game.rooms[dest] = remote
    },
  }
}

test('home workers, renewals and construction take priority over scouting', () => {
  const f = fixture()
  f.crew[0].ticksToLive = 80
  assert.equal(f.tick().spawned, null)
  f.crew[0].ticksToLive = 900
  Memory.v13e.lastSpawn = Game.time + 1
  assert.equal(f.tick().spawned, null)
  Memory.v13e.infra = { paid: Game.time + 1 }
  assert.equal(f.tick().spawned, null)
  f.sp.room.energyAvailable = 799
  assert.equal(f.tick().spawned, null)
  f.sp.room.energyAvailable = 800
  assert.equal(f.tick().spawned, 'scout')
  assert.deepEqual(f.orders[0].body, [MOVE])
  assert.equal(f.orders[0].memory.remote, true)
})

test('single-source home can dispatch only after the fleet is ready', () => {
  const f = fixture()
  f.crew.shift()
  assert.equal(f.tick().spawned, null)
  f.P.coords[0].pop()
  assert.equal(f.tick().spawned, 'scout')
})

test('no scouting across closed, mismatched novice, highway or keeper borders', () => {
  const f = fixture()
  Game.map.describeExits = () => ({ 1: 'E20N21', 3: 'E24N24', 5: 'E21N21', 7: dest })
  Game.map.getRoomStatus = (n) => ({ status: n === home ? 'novice' : n === dest ? 'normal' : 'closed' })
  assert.equal(f.tick().spawned, null)
  Game.map.getRoomStatus = (n) => ({ status: n === home ? 'normal' : 'closed' })
  assert.equal(f.tick().spawned, null)
  Game.map.describeExits = () => ({ 1: 'E20N21', 3: 'E24N24' })
  Game.map.getRoomStatus = () => ({ status: 'normal' })
  assert.equal(f.tick().spawned, null)
})

test('a novice wall over the whole exit blocks dispatch even on walkable terrain', () => {
  const f = fixture()
  f.exits[FIND_STRUCTURES] = [{ structureType: STRUCTURE_WALL, pos: f.spot(49, 22, home) }]
  f.crew.push(f.creep('scout'))
  assert.deepEqual(f.tick().blocked, [])
  assert.deepEqual(f.tick().blocked, [dest])
  assert(f.moves.length > 0, 'scout walks back toward home after the exit is blocked')
})

test('a stationary scout abandons a blocked crossing and enters cooldown', () => {
  const f = fixture()
  f.crew.push(f.creep('scout'))
  for (let i = 0; i < 10; i++) f.tick()
  assert.deepEqual(f.tick().blocked, [dest])
  assert(f.moves.length >= 9, 'scout remains mobile while the crossing is in cooldown')
})

test('unreachable distant terrain does not trigger remote mining', () => {
  const f = fixture()
  f.visible()
  PathFinder.search = () => ({ incomplete: true, path: [] })
  assert.deepEqual(f.tick().blocked, [dest])
  assert.equal(f.orders.length, 0)
})

for (const reason of ['owner', 'reservation', 'hostile', 'site', 'power', 'structure']) {
  test('rejects ' + reason + ' in a visible neutral room and withdraws an existing crew', () => {
    const f = fixture()
    f.visible()
    assert.equal(f.tick().spawned, 'rm')
    const miner = f.creep('rm', f.remote, f.spot(7, 23))
    const rv = f.creep('rv', f.remote, f.spot(15, 23))
    f.crew.push(miner, rv)
    f.remote.controller.reservation = { username: 'self', ticksToEnd: 10 }
    const active = f.tick()
    assert.equal(active.reserved, 10)
    assert.deepEqual(f.acts, ['mine', 'reserve'])
    f.acts.length = 0
    if (reason === 'owner') f.remote.controller.owner = { username: 'other' }
    else if (reason === 'reservation') f.remote.controller.reservation.username = 'other'
    else
      f.objects[
        {
          hostile: FIND_HOSTILE_CREEPS,
          site: FIND_HOSTILE_CONSTRUCTION_SITES,
          power: FIND_HOSTILE_POWER_CREEPS,
          structure: FIND_HOSTILE_STRUCTURES,
        }[reason]
      ] = [{}]
    const halted = f.tick()
    assert.equal(halted.target, null)
    assert.equal(halted.reserved, 0)
    assert.equal(halted.spawned, null)
    assert.deepEqual(halted.blocked, [dest])
    assert.deepEqual(f.acts, [])
    assert.deepEqual(f.moves, [
      [0, 22],
      [0, 22],
    ])
    // With arrival edge reached, the game automatically returns the unit.
    miner.pos = f.spot(0, 22)
    rv.pos = f.spot(0, 22)
    f.tick()
    assert.equal(f.moves.length, 2)
    delete Game.rooms[dest]
    assert.equal(f.tick().target, null)
  })
}

test('replace a retiring reserver only once and before a lapse, with proven deliveries', () => {
  const f = fixture()
  f.visible()
  const old = f.creep('rv', f.remote, f.spot(15, 23))
  f.crew.push(f.creep('rm', f.remote, f.spot(7, 23)), f.creep('rc', f.remote, f.spot(6, 23)), old)
  old.ticksToLive = 20
  assert.equal(f.tick().spawned, null)
  Memory.v13e.outposts.rooms[dest].delivered = 100
  f.remote.controller.reservation = { username: 'self', ticksToEnd: 80 }
  assert.equal(f.tick().spawned, null)
  f.remote.controller.reservation.ticksToEnd=1
  assert.equal(f.tick().spawned, 'rv')
  f.crew.push(f.creep('rv', f.remote, f.spot(14, 23)))
  assert.equal(f.tick().spawned, null)
})

test('cannot dispatch reserver on speculative profit or inadequate capacity', () => {
  const f = fixture()
  f.visible()
  f.crew.push(f.creep('rm', f.remote, f.spot(7, 23)), f.creep('rc', f.remote, f.spot(6, 23)))
  assert.equal(f.tick().spawned, null)
  Memory.v13e.outposts.rooms[dest].delivered = 100
  f.sp.room.energyCapacityAvailable = f.sp.room.energyAvailable = 600
  assert.equal(f.tick().spawned, null)
  f.sp.room.energyCapacityAvailable = f.sp.room.energyAvailable = 800
  assert.equal(f.tick().spawned, 'rv')
  assert.deepEqual(f.orders.at(-1).body, [CLAIM, MOVE])
})

test('remote truck clears the mining tile and records only actual delivered cargo', () => {
  const f = fixture()
  f.visible()
  const t = f.creep('rc', f.remote, f.spot(7, 23))
  f.crew.push(f.creep('rm', f.remote, f.spot(5, 23)), t)
  f.tick()
  assert.deepEqual(f.moves.at(-1), [0, 22])
  t.room = f.sp.room
  t.pos = f.spot(37, 22, home)
  t.memory.returning = true
  t.store.energy = 130
  f.sp.store.energy = 100
  f.sp.store.getFreeCapacity = () => 200
  assert.equal(f.tick().delivered, 0)
  assert.equal(f.tick().delivered, 0)
  t.store.energy = 40
  assert.equal(f.tick().delivered, 90)
})

test('committed miner has extra travel time but stale intel never spawns new miners', () => {
  const f = fixture()
  f.visible()
  assert.equal(f.tick().spawned, 'rm')
  Memory.v13e.outposts.rooms[dest].source.cost = 66
  f.crew.push(f.creep('rm'))
  delete Game.rooms[dest]
  Game.time += 130
  assert.equal(f.tick().target, dest)
  f.crew.pop()
  assert.equal(f.tick().target, null)
})

test('the scout leaves an owned border next tick and steps into home on reentry', () => {
  const f = fixture()
  const scout = f.creep('scout', f.remote, f.spot(0, 22))
  f.crew.push(scout)
  f.remote.controller.owner = { username: 'neighbor' }
  f.visible()
  assert.deepEqual(f.tick().blocked, [dest])
  assert.deepEqual(f.moves, [])
  scout.room = f.sp.room
  scout.pos = f.spot(49, 22, home)
  delete Game.rooms[dest]
  f.tick()
  assert.deepEqual(f.moves, [[36, 22]])
  Game.time += 501
  scout.pos = f.spot(48, 22, home)
  assert.equal(f.tick().target, null)
  assert.deepEqual(f.moves.at(-1), [49, 22])
  // A cooldown alone must never authorize mining. A fresh inspection can.
  f.visible()
  delete f.remote.controller.owner
  assert.equal(f.tick().target, dest)
})

test('no further remote labor or reservation ordered on loss of local haulers', () => {
  const f = fixture()
  f.visible()
  f.crew.push(f.creep('rm', f.remote, f.spot(7, 23)), f.creep('rc', f.remote, f.spot(6, 23)))
  f.tick()
  Memory.v13e.outposts.rooms[dest].delivered = 1900
  f.crew.splice(2, 2)
  assert.equal(f.tick().spawned, null)
  assert.equal(f.tick().spawned, null)
})

test('reservation access denied by server prevents repeating the investment', () => {
  const f = fixture()
  f.visible()
  const agent = f.creep('rv', f.remote, f.spot(15, 23))
  agent.reserveController = () => ERR_ACCESS_DENIED
  f.crew.push(f.creep('rm', f.remote, f.spot(7, 23)), f.creep('rc', f.remote, f.spot(6, 23)), agent)
  f.tick()
  assert.equal(Memory.v13e.outposts.denied, true)
  Memory.v13e.outposts.rooms[dest].delivered = 1900
  f.crew.pop()
  assert.equal(f.tick().spawned, null)
})

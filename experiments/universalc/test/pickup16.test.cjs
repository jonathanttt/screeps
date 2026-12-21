'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
Object.assign(global, require('@screeps/common/lib/constants'))
const { loading, collect, run } = require('../src/remote.js')

const id = (x, y) => 50 * y + x
class Position {
  constructor(x, y, roomName = 'E22N22') {
    Object.assign(this, { x, y, roomName })
  }
  getRangeTo(p) {
    return Math.max(Math.abs(this.x - p.x), Math.abs(this.y - p.y))
  }
  isNearTo(p) {
    return this.getRangeTo(p) <= 1
  }
  inRangeTo(p, d) {
    return this.getRangeTo(p) <= d
  }
}
global.RoomPosition = Position
class Matrix {
  constructor() {
    this.m = new Uint8Array(2500)
  }
  set(x, y, n) {
    this.m[id(x, y)] = n
  }
  get(x, y) {
    return this.m[id(x, y)]
  }
}

function fixture() {
  global.Game = { time: 1 }
  const pos = (x, y) => new Position(x, y)
  const src = { pos: pos(7, 43), id: 'mine', energy: 1400 }
  const post = pos(6, 42)
  const items = {
    [FIND_CREEPS]: [],
    [FIND_SOURCES]: [src],
    [FIND_DROPPED_RESOURCES]: [],
    [FIND_STRUCTURES]: [],
    [FIND_MINERALS]: [],
  }
  const room = {
    name: post.roomName,
    controller: { pos: pos(5, 30) },
    find: (type) => items[type] || [],
  }
  const pile = (x, y, amount, resourceType = RESOURCE_ENERGY) => {
    const drop = { pos: pos(x, y), amount, resourceType }
    items[FIND_DROPPED_RESOURCES].push(drop)
    return drop
  }
  const truck = (x, y) => {
    const c = {
      pos: pos(x, y),
      room,
      memory: {},
      moves: [],
      taken: [],
      store: {
        energy: 0,
        getFreeCapacity() {
          return 300 - this.energy
        },
      },
      moveTo(where, opts) {
        const mask = opts.costCallback(room.name, new Matrix())
        assert.equal(mask.get(0, 41), 255)
        assert.equal(opts.maxRooms, 1)
        if (where.x === 0) assert.equal(mask.get(where.x, where.y), 1)
        else if (opts.range === 0) assert.equal(mask.get(post.x, post.y), 255)
        c.moves.push([where.x, where.y, opts.range])
        return OK
      },
      pickup(drop) {
        c.taken.push(drop)
        return OK
      },
    }
    items[FIND_CREEPS].push(c)
    return c
  }
  const frame = () => loading(room, { x: src.pos.x, y: src.pos.y }, {})
  const work = (c, dock = frame()) => {
    collect(c, post, src, dock)
    return dock.stats
  }
  const walls = new Set()
  const paths = []
  // Independent eight-way search over the exact mask, endpoints and goals
  // passed into the native PathFinder. No weighted tiles in these fixtures.
  global.PathFinder = {
    CostMatrix: Matrix,
    search(start, goals, opts) {
      assert.equal(opts.maxRooms, 1)
      assert.equal(opts.roomCallback('E23N22'), false)
      const mask = opts.roomCallback(room.name)
      assert.equal(mask.get(7, 43), 255)
      assert.equal(mask.get(6, 42), 255)
      assert.equal(mask.get(5, 30), 255)
      assert.equal(mask.get(0, 42), 255)
      const q = [{ point: start, path: [] }]
      const seen = new Set([id(start.x, start.y)])
      for (const { point, path } of q) {
        if (goals.some((o) => point.inRangeTo(o.pos, o.range))) {
          paths.push(path)
          return { path, incomplete: false }
        }
        for (let x = point.x - 1; x <= point.x + 1; x++)
          for (let y = point.y - 1; y <= point.y + 1; y++) {
            const k = id(x, y)
            if (seen.has(k) || mask.get(x, y) === 255 || walls.has(k)) continue
            seen.add(k)
            q.push({ point: pos(x, y), path: path.concat(pos(x, y)) })
          }
      }
      paths.push(null)
      return { path: [], incomplete: true }
    },
  }
  return { pos, items, post, src, pile, truck, frame, work, walls, paths }
}

test('outside pile across a wall has a real walkable stance, cached while moving', () => {
  const f = fixture()
  const c = f.truck(7, 41)
  const ore = f.pile(8, 43, 2400)
  for (let x = 2; x <= 48; x++) if (x !== 6) f.walls.add(id(x, 42))
  assert.equal(f.work(c).plans, 1)
  const path = f.paths[0],
    last = path.at(-1)
  assert(path.length >= 12)
  assert(last.isNearTo(ore.pos))
  assert.deepEqual(c.moves, [[last.x, last.y, 0]])
  for (const p of path.slice(0, -1)) {
    c.pos = p
    Game.time++
    f.work(c)
  }
  assert.equal(f.paths.length, 1)
  c.pos = last
  Game.time++
  assert.equal(f.work(c).attempts, 1)
  assert.deepEqual(c.taken, [ore])
  assert.equal(c.memory.pickup16, undefined)
})

test('blocked pickups fall back to transfer range and retry after a bounded cooldown', () => {
  const f = fixture(),
    c = f.truck(4, 41)
  f.pile(8, 43, 600)
  for (let x = 7; x <= 9; x++) for (let y = 42; y <= 44; y++) f.walls.add(id(x, y))
  f.work(c)
  assert.equal(f.paths[0], null)
  assert.deepEqual(c.moves.at(-1), [6, 42, 1])
  for (let i = 0; i < 7; i++) {
    Game.time++
    f.work(c)
  }
  assert.equal(f.paths.length, 1)
  f.walls.clear()
  Game.time++
  f.work(c)
  assert.equal(f.paths.length, 2)
  assert.equal(c.moves.at(-1)[2], 0)
})

test('two vehicles do not target one stance and skip occupants, barriers and minerals', () => {
  const f = fixture(),
    a = f.truck(3, 40),
    b = f.truck(3, 41),
    ore = f.pile(7, 44, 1200)
  const occupied = f.pos(6, 43)
  f.items[FIND_CREEPS].push({ pos: occupied })
  f.items[FIND_STRUCTURES].push({ pos: f.pos(6, 44), structureType: STRUCTURE_WALL })
  f.items[FIND_MINERALS].push({ pos: f.pos(8, 43) })
  const dock = f.frame()
  f.work(a, dock)
  f.work(b, dock)
  assert.notDeepEqual(a.moves[0], b.moves[0])
  for (const c of [a, b]) {
    const [x, y, r] = c.moves[0]
    assert.equal(r, 0)
    assert(!['6,43', '6,44', '8,43'].includes([x, y].join(',')))
    assert(f.pos(x, y).isNearTo(ore.pos))
  }
  Game.time++
  ore.amount = 0
  f.work(a)
  assert.deepEqual(a.moves.at(-1), [6, 42, 1])
})

test('only unclaimed energy near the chosen source counts, including off-post overflow', () => {
  const f = fixture(),
    a = f.truck(8, 44),
    b = f.truck(9, 44)
  const ore = f.pile(8, 43, 170)
  f.pile(7, 44, 900, RESOURCE_HYDROGEN)
  f.pile(9, 43, 3000)
  const dock = f.frame()
  f.work(a, dock)
  f.work(b, dock)
  assert.deepEqual(a.taken, [ore])
  assert.deepEqual(b.taken, [])
  assert.equal(dock.stats.ground, 170)
  assert.equal(dock.stats.attempts, 1)
  assert.equal(dock.stats.plans, 0)
})

test('a stalled cached vehicle replans, a depleted source releases a partial load', () => {
  const f = fixture(),
    c = f.truck(3, 41)
  const ore = f.pile(6, 42, 200)
  f.work(c)
  const [x, y] = c.moves[0]
  f.truck(x, y)
  for (let i = 0; i < 3; i++) {
    Game.time++
    f.work(c)
  }
  assert.equal(f.paths.length, 2)
  assert.notDeepEqual(c.moves.at(-1), c.moves[0])
  ore.amount = 0
  c.pos = f.pos(5, 42)
  c.store.energy = 50
  f.src.energy = 0
  f.work(c)
  assert.equal(c.memory.returning, true)
})

test('new enemy intel overrides an existing pickup route and nearby cargo immediately', () => {
  const f = fixture(),
    c = f.truck(7, 41),
    dest = c.room.name,
    home = 'E21N22'
  f.pile(8, 43, 300)
  f.work(c)
  assert(c.memory.pickup16.spot)
  const sp = { room: { name: home }, owner: { username: 'self' } }
  Object.assign(c.memory, { remote: true, v13e: true, role: 'rc', target: dest })
  c.memory.gate = { to: home, from: dest, p: [0, 22] }
  c.my = true
  Game.rooms = { [home]: sp.room, [dest]: c.room }
  Game.map = { describeExits: (n) => (n === home ? { [RIGHT]: dest } : { [LEFT]: home }) }
  global.Memory = {
    v13e: {
      outposts: {
        home,
        target: dest,
        rooms: { [dest]: { checked: 1, source: f.src } },
        delivered: 0,
      },
    },
  }
  f.items[FIND_HOSTILE_CREEPS] = [{}]
  f.pile(6, 42, 150)
  c.moves = []
  Game.time++
  run(sp, { coords: [[[5, 7]]] }, [c])
  assert.equal(Memory.v13e.remoteStatus.target, null)
  assert.equal(Memory.v13e.remoteStatus.pickup, undefined)
  assert.deepEqual(c.taken, [])
  assert.deepEqual(c.moves, [[0, 22, 0]])
})

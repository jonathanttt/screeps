'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const C = require('@screeps/common/lib/constants')
Object.assign(global, C)
const planner = require('../src/planner.js')

const at = ([x, y]) => ({ pos: { x, y } })
const range = ([x, y], [a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b))
function fixture(name, config = {}) {
  const {
    spawn = [10, 10],
    sources = [[19, 20]],
    ctrl = [32, 16],
    minerals = [],
    buildings = [],
    sites = [],
    terrain = '0'.repeat(2500),
  } = config
  const objects = {
    [C.FIND_SOURCES]: sources.map(at),
    [C.FIND_MINERALS]: minerals.map(at),
    [C.FIND_STRUCTURES]: buildings,
    [C.FIND_MY_CONSTRUCTION_SITES]: sites,
  }
  const room = {
    name,
    controller: at(ctrl),
    find: (kind) => objects[kind],
    getTerrain: () => ({ get: (x, y) => +terrain[50 * y + x] }),
  }
  const sp = { ...at(spawn), structureType: C.STRUCTURE_SPAWN, id: 'sp' + name, room }
  objects[C.FIND_STRUCTURES].push(sp)
  return sp
}

const surveys = require('node:fs').existsSync(
  require('node:path').resolve(__dirname, '../../spawn-plans.json'),
)
  ? require('../../spawn-plans.json')
  : []
for (const survey of surveys) {
  const { room, best, targets } = survey
  test('matches independent offline weighted distances on ' + room, () => {
    const entities = require('../../' + room + '-sites.json')
    const coords = (type) => entities.filter((o) => o.type === type).map((o) => [o.x, o.y])
    const sp = fixture(room, {
      spawn: best.pos,
      ctrl: coords('controller')[0],
      sources: coords('source').reverse(),
      minerals: coords('mineral'),
      buildings: entities
        .filter((o) => o.type === 'constructedWall')
        .map((o) => ({ structureType: o.type, pos: { x: o.x, y: o.y } })),
      terrain: require('../../' + room + '.json').terrain[0].terrain,
    })
    const p = planner.get(sp)
    assert.equal(p.coords[0].length, 2)
    assert(p.costs[0] <= p.costs[1])
    assert.equal(p.terrain[0].length, 2500)
    for (const i of [0, 1, 4]) {
      const dest = i === 4 ? p.controllers[0] : p.coords[0][i]
      const index = targets.findIndex((t) => !range(t, dest))
      assert.equal(p.steps[i], best.steps[index])
      assert.equal(p.costs[i], best.cost[index])
      const path = p.routes[i].map(([r, x, y]) => {
        assert.equal(r, 0)
        return [x, y]
      })
      assert.deepEqual(path[0], best.pos)
      assert.equal(path.length, p.steps[i] + 1)
      assert(range(path.at(-1), dest) <= (i === 4 ? 3 : 1))
      let cost = 0
      for (let j = 1; j < path.length; j++) {
        const [x, y] = path[j]
        const tile = p.terrain[0][50 * y + x]
        assert.notEqual(tile, '1')
        assert.equal(range(path[j - 1], path[j]), 1)
        cost += tile === '2' ? 5 : 1
      }
      assert.equal(cost, p.costs[i])
      if (i < 2) {
        assert.deepEqual(path.at(-1), p.posts[i])
        assert.equal(range(p.posts[i], p.docks[i]), 1)
        assert.notDeepEqual(p.docks[i], p.spawn)
      }
    }
    if (survey.seats) assert.deepEqual(p.seats.slice().sort(), survey.seats.slice(0, 2).sort())
    assert.deepEqual(JSON.parse(JSON.stringify(p)), p)
    sp.room.find = () => {
      throw Error('should use the cached plan')
    }
    assert.equal(planner.get(sp), p)
  })
}

test('single source keeps controller slot 4 and does not invent a second source', () => {
  const p = planner.get(fixture('E1N1', { sources: [[12, 12]] }))
  assert.deepEqual(p.coords, [[[12, 12]]])
  assert.deepEqual(p.routes[1], [])
  assert.equal(p.steps[0], 1)
  assert(range(p.docks[0], p.spawn) === 1)
  assert(p.steps[4] > 0)
})

test('a full barrier blocks the far source even with a road on a room exit', () => {
  const buildings = Array.from({ length: 48 }, (_, i) => ({
    ...at([18, i + 1]),
    structureType: C.STRUCTURE_WALL,
  }))
  buildings.push({ ...at([18, 0]), structureType: C.STRUCTURE_ROAD })
  const p = planner.get(
    fixture('E1N2', {
      sources: [
        [15, 11],
        [20, 13],
      ],
      buildings,
    }),
  )
  assert.deepEqual(p.coords, [[[15, 11]]])
  assert.deepEqual(p.routes[4], [])
  assert.equal(p.terrain[0][18], '1')
})

test('nonwalking sites and private hostile ramparts are blocked', () => {
  const sp = fixture('E1N3', {
    buildings: [{ ...at([11, 11]), structureType: C.STRUCTURE_RAMPART, my: false, isPublic: false }],
    sites: [{ ...at([12, 12]), structureType: C.STRUCTURE_EXTENSION }],
    minerals: [[13, 13]],
  })
  const p = planner.get(sp)
  for (const n of [10, 11, 12, 13]) assert.equal(p.terrain[0][n * 51], '1')
  const other = fixture('E1N3', { spawn: [25, 35] })
  assert.deepEqual(planner.get(other).spawn, [25, 35])
})

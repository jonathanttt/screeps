'use strict'

// Build the home layout from the visible room. Only numbers and strings are
// retained in the cache. Room objects and positions expire at the next tick.
const cache = Object.create(null)
const index = (p) => 50 * p.y + p.x
const xy = (i) => [i % 50, (i / 50) | 0]
const neighbors = [-51, -50, -49, -1, 1, 49, 50, 51]

function mapTiles(sp, sources) {
  const room = sp.room
  const terrain = room.getTerrain()
  const tiles = new Uint8Array(2500).fill(1)
  // Never use exits as workstations or shortcuts through the next room.
  for (let y = 1; y < 49; y++)
    for (let x = 1; x < 49; x++) {
      const tile = terrain.get(x, y)
      tiles[50 * y + x] = tile & TERRAIN_MASK_WALL ? 1 : tile & TERRAIN_MASK_SWAMP ? 2 : 0
    }
  const structures = room.find(FIND_STRUCTURES)
  for (const s of structures) {
    const { x, y } = s.pos
    if (s.structureType === STRUCTURE_ROAD && x > 0 && x < 49 && y > 0 && y < 49) tiles[index(s.pos)] = 0
  }
  const block = (obj) => {
    tiles[index(obj.pos)] = 1
  }
  sources.forEach(block)
  room.find(FIND_MINERALS).forEach(block)
  block(room.controller)
  for (const s of structures) {
    if (
      s.structureType === STRUCTURE_RAMPART
        ? !s.my && !s.isPublic
        : OBSTACLE_OBJECT_TYPES.includes(s.structureType)
    )
      block(s)
  }
  for (const s of room.find(FIND_MY_CONSTRUCTION_SITES)) {
    if (OBSTACLE_OBJECT_TYPES.includes(s.structureType)) block(s)
  }
  return tiles
}

// Integer cost buckets give one shortest-path tree for all sources and the
// controller. A loaded creep pays 1 on plains and 5 on swamps. Prefer fewer
// steps for ties and keep the predecessor for the extension build exclusion.
function search(start, tiles) {
  const cost = new Uint16Array(2500).fill(65535)
  const steps = new Uint16Array(2500)
  const prev = new Uint16Array(2500)
  cost[start] = 0
  const queue = [[start]]
  for (let d = 0; d < queue.length; d++) {
    if (!queue[d]) continue
    for (const i of queue[d]) {
      if (cost[i] !== d) continue
      for (const delta of neighbors) {
        const j = i + delta
        if (tiles[j] === 1) continue
        const next = d + (tiles[j] === 2 ? 5 : 1)
        if (next > cost[j] || (next === cost[j] && steps[i] + 1 >= steps[j])) continue
        cost[j] = next
        steps[j] = steps[i] + 1
        prev[j] = i
        if (!queue[next]) queue[next] = []
        queue[next].push(j)
      }
    }
  }
  for (let i = 0; i < tiles.length; i++) if (cost[i] === 65535) tiles[i] = 1
  function route(i) {
    const path = []
    for (; i !== start; i = prev[i]) path.push([0, ...xy(i)])
    path.push([0, ...xy(start)])
    return path.reverse()
  }
  function nearby(pos, range) {
    const out = []
    for (let y = Math.max(1, pos.y - range); y <= Math.min(48, pos.y + range); y++) {
      for (let x = Math.max(1, pos.x - range); x <= Math.min(48, pos.x + range); x++) {
        const i = y * 50 + x
        if (i !== start && tiles[i] !== 1) out.push(i)
      }
    }
    return out.sort(compare)
  }
  function compare(a, b) {
    return cost[a] - cost[b] || steps[a] - steps[b] || a - b
  }
  return { cost, steps, prev, route, nearby, compare }
}

function analyze(sp) {
  const room = sp.room,
    sources = room.find(FIND_SOURCES)
  const start = index(sp.pos),
    tiles = mapTiles(sp, sources)
  const tree = search(start, tiles)
  const fields = []
  for (const source of sources) {
    const seats = tree.nearby(source.pos, 1)
    for (const post of seats) {
      // The previous tile provides a reachable handoff without walking
      // through the miner. For a one-step mine, pick another adjacent tile.
      const dock =
        tree.prev[post] !== start
          ? tree.prev[post]
          : neighbors
              .map((d) => post + d)
              .filter((i) => i !== start && tiles[i] !== 1 && tree.prev[i] !== post)
              .sort(tree.compare)[0]
      if (dock === undefined) continue
      fields.push({ source, post, dock, seats: seats.length })
      break
    }
  }
  fields.sort((a, b) => tree.compare(a.post, b.post) || index(a.source.pos) - index(b.source.pos))
  const upgrade = tree.nearby(room.controller.pos, 3)[0]
  const targets = [fields[0]?.post, fields[1]?.post, undefined, undefined, upgrade]
  return {
    rooms: [room.name],
    spawn: xy(start),
    controllers: [xy(index(room.controller.pos))],
    coords: [fields.map((f) => xy(index(f.source.pos)))],
    posts: fields.map((f) => xy(f.post)),
    docks: fields.map((f) => xy(f.dock)),
    seats: fields.map((f) => f.seats),
    terrain: [tiles.join('')],
    steps: targets.map((i) => (i === undefined ? 0 : tree.steps[i])),
    costs: targets.map((i) => (i === undefined ? 0 : tree.cost[i])),
    routes: targets.map((i) => (i === undefined ? [] : tree.route(i))),
    pioneer: false,
    remoteSources: 0,
    upgraders: 4,
    fleet: 1,
  }
}

function get(sp) {
  const key = sp.room.name + '/' + sp.id + '/' + index(sp.pos)
  if (!cache[key]) cache[key] = analyze(sp)
  return cache[key]
}

module.exports = { get }

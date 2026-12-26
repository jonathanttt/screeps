'use strict'

// One room, one decision per tick. Never retain RoomObjects between ticks.
const policy = typeof require.resolve === 'function' ?
  require(require.resolve('./defense173')) : require('defense173')
const E = RESOURCE_ENERGY
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
const active = (c, type) => c.body.some(p => p.type === type && p.hits > 0)

function run(room, prior) {
  const config = Memory.v13eDefense || {}
  const status = { towers: 0, shots: [], reason: 'disabled', deficit: 0 }
  const result = { status, refill: [], attackers: [], enabled: config.enabled !== false }
  if (!result.enabled || !room.controller?.my) return result
  const structures = room.find(FIND_MY_STRUCTURES)
  const towers = structures.filter(s => s.structureType === STRUCTURE_TOWER && s.isActive())
  status.towers = towers.length
  const ally = c => Array.isArray(config.allies) && config.allies.includes(c.owner?.username)
  const strangers = room.find(FIND_HOSTILE_CREEPS).filter(c => !ally(c) && !c.spawning)
  // A passing hauler, worker or scout is not evidence of an attack. Include
  // support units while armed intruders are present, and adjacent dismantlers.
  const attackers = strangers.filter(c => active(c, ATTACK) || active(c, RANGED_ATTACK) ||
    (active(c, WORK) && structures.some(s => s.structureType !== STRUCTURE_CONTROLLER && c.pos.isNearTo(s))) ||
    (active(c, CLAIM) && distance(c.pos, room.controller.pos) <= 2))
  // Keep tracking a healer after its attacker falls, but do not target
  // an unrelated player's healer.
  const previous = prior?.support || []
  const support = strangers.filter(c => active(c, HEAL) &&
    (previous.includes(c.id) || attackers.some(a => a.owner.username === c.owner.username)))
  const hostiles = strangers.filter(c => attackers.includes(c) || support.includes(c))
  status.support = support.map(c => c.id)
  const elsewhere = Object.values(Game.rooms).some(r =>
    r.name !== room.name && r.controller?.my && r.controller.safeMode > 0)
  const plan = policy.propose({
    tick: Game.time, controller: room.controller, protectedElsewhere: elsewhere,
    structures, creeps: hostiles.length ? room.find(FIND_MY_CREEPS) : [], hostiles,
  })
  status.reason = plan.reason
  result.attackers = attackers
  status.threats = attackers.length
  for (const [id, targetId] of plan.shots) {
    const tower = towers.find(t => t.id === id)
    const target = hostiles.find(h => h.id === targetId)
    if (tower && target && !target.my && target.room.name === room.name)
      status.shots.push({ id, targetId, code: tower.attack(target) })
  }
  if (plan.activate && !elsewhere && config.safeMode !== false)
    status.safeModeCode = room.controller.activateSafeMode()
  status.safeMode = room.controller.safeMode || 0
  for (const item of plan.refill) {
    const tower = towers.find(t => t.id === item.id)
    if (tower) {
      result.refill.push({ tower, need: item.need })
      status.deficit += item.need
    }
  }
  return result
}

// Divert at most one outgoing truck. Preserve the home restart budget and
// the protected upgrader delivery in peacetime. Ignore old assignments after
// a tower disappears or is filled by another unit.
function assign(defense, trucks, protectedTruck, need, sp) {
  if (!defense?.refill.length) return
  const { tower, need: missing } = defense.refill[0]
  const urgent = defense.status.threats > 0 && tower.store[E] < 100
  if (!urgent && (need > 0 || sp.room.energyAvailable < 300)) return
  const rank = c => (c.memory.tower === tower.id ? -100 : 0) + distance(c.pos, tower.pos)
  const truck = trucks.filter(c => c.memory.out && c.store[E] && c.room.name === sp.room.name &&
    (urgent || c !== protectedTruck)).sort((a,b) => rank(a) - rank(b))[0]
  if (!truck) return
  const amount = Math.min(missing, truck.store[E], tower.store.getFreeCapacity(E))
  if (!amount) return
  truck.memory.tower = tower.id
  const action = defense.status.resupply = { truck: truck.name, id: tower.id, amount }
  if (truck.pos.isNearTo(tower)) {
    action.transfer = truck.transfer(tower, E, amount)
    delete truck.memory.tower
  } else {
    action.move = truck.moveTo(tower, { range: 1, maxRooms: 1, reusePath: 3 })
    if (action.move === ERR_NO_PATH) {
      delete truck.memory.tower
      return
    }
  }
  return truck
}

// Bias placement toward a known entrance, otherwise defend the economic core.
// Only score tiles that pass the infrastructure planner's route and ring tests.
function placement(room, sp) {
  const entry = Memory.v13eDefense?.entry
  if (Array.isArray(entry) && entry.length === 2 &&
      entry.every(n => Number.isInteger(n) && n >= 0 && n <= 49) &&
      entry.some(n => n === 0 || n === 49)) {
    return { x: Math.round((entry[0]*2 + sp.pos.x)/3), y: Math.round((entry[1]*2 + sp.pos.y)/3) }
  }
  return { x: Math.round((room.controller.pos.x + sp.pos.x)/2),
    y: Math.round((room.controller.pos.y + sp.pos.y)/2) }
}

module.exports = { run, assign, placement }

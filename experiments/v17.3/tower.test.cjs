'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { chooseTarget, towerPower } = require('./tower.js')

const tower = (x, y, energy = 250) => ({ x, y, store: { energy } })
const attackers = [
  tower(22, 10), tower(19, 15),
]
const body = counts => Object.entries(counts).flatMap(([type, n]) =>
  Array.from({ length: n }, () => ({ type, hits: 100 })))
const fighter = { _id: 'a', x: 28, y: 1, hits: 5000,
  body: body({ attack: 2, ranged_attack: 3, tough: 16, work: 4, move: 25 }) }
const medic = { _id: 'b', x: 29, y: 0, hits: 5000, body: body({ heal: 25, move: 25 }) }

test('tower falloff uses Chebyshev distance, capped at ranges 5 and 20', () => {
  assert.deepEqual([1, 5, 6, 15, 20, 25].map(d =>
    towerPower(tower(0, 0), { x: d, y: d })), [600, 600, 570, 300, 150, 150])
  assert.deepEqual(attackers.map(t => towerPower(t, fighter)), [480, 330])
})

test('all towers target the same threat without mutating room objects', () => {
  const enemies = Object.freeze([medic, fighter])
  const before = JSON.stringify(enemies)
  assert.equal(chooseTarget(attackers, enemies), fighter)
  assert.equal(chooseTarget(attackers, [fighter, medic], 'healer'), medic)
  assert.equal(chooseTarget(attackers, [medic]), medic)
  assert.equal(JSON.stringify(enemies), before)
})

test('do not attack scouts, dead or spawning targets, or use unpowered towers', () => {
  assert.equal(chooseTarget([tower(0, 0, 9)], [fighter]), null)
  assert.equal(chooseTarget([tower(0, 0, 10)], [fighter]), fighter)
  assert.equal(chooseTarget(attackers, [
    { ...fighter, hits: 0 }, { ...fighter, spawning: true },
    { ...fighter, body: body({ move: 1 }) },
    { ...fighter, body: [{ type: 'attack', hits: 0 }] },
  ]), null)
})

test('among armed targets, account for adjacent versus ranged healing', () => {
  const t = [tower(26, 3)]
  const other = { ...fighter, _id: 'c', x: 26, hits: 4800 }
  assert.equal(chooseTarget(t, [fighter, medic, other]), other)
  assert.equal(chooseTarget(t, [{ ...medic, x: 25 }, fighter, other]), fighter)
})

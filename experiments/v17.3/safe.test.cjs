'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { decide } = require('./safe.js')

const body = parts => Object.entries(parts).flatMap(([type, n]) =>
  Array.from({ length: n }, () => ({ type, hits: 100 })))
const controller = { x: 24, y: 19, level: 5, user: 'home', safeModeAvailable: 4, downgradeTime: 80100 }
const fighter = { x: 28, y: 1, hits: 5000, body: body({ attack: 2, ranged_attack: 3, work: 4, tough: 16, move: 25 }) }
const medic = { x: 29, y: 0, hits: 5000, body: body({ heal: 25, move: 25 }) }
const truck = { type: 'creep', x: 24, y: 6, hits: 1200, hitsMax: 1200 }
const tower = (y, energy) => ({ type: 'tower', x: 28, y, hits: 3000, hitsMax: 3000, store: { energy } })
const room = { tick: 100, controller, hostiles: [medic, fighter], assets: [truck] }
const activate = (mode, options = {}) => decide({ ...room, ...options, mode }).activate

test('modes distinguish entry, reachable targets and visible damage', () => {
  assert.equal(activate('off'), false)
  assert.equal(activate('entry', { assets: [] }), true)
  assert.equal(activate('near', { assets: [{ ...truck, y: 7 }] }), false)
  assert.equal(activate('near'), true)
  assert.equal(activate('damage'), false)
  assert.equal(activate('damage', { assets: [{ ...truck, hits: 1100 }] }), true)
  assert.equal(activate('damage', { assets: [{ ...truck, hits: 1100, y: 20 }] }), false)
})

test('no active attack, no charge spent on scouts, healers or disabled attackers', () => {
  const scout = { ...fighter, body: [...body({ move: 1 }), { type: 'attack', hits: 0 }] }
  for (const mode of ['entry', 'near', 'damage', 'fallback']) {
    assert.equal(activate(mode, { hostiles: [medic, scout], assets: [{ ...truck, hits: 1 }] }), false)
  }
})

test('fallback distinguishes healing, range, sustained fire and fragile targets', () => {
  assert.equal(activate('fallback'), true)
  // Range 15 delivers 300 against an adjacent healer providing 300.
  assert.equal(activate('fallback', { towers: [tower(16, 1000)] }), true)
  const towers = [tower(4, 60), tower(5, 60)]
  assert.equal(activate('fallback', { towers }), false)
  assert.equal(activate('fallback', { towers: [tower(4, 50), tower(5, 50)] }), true)
  assert.equal(activate('fallback', { towers, assets: [{ ...truck, hits: 100 }] }), true)
})

test('controller gates follow raw engine timestamps and do not mutate the input', () => {
  const before = JSON.stringify(room)
  for (const state of [{ user: null }, { safeMode: 101 }, { safeModeAvailable: 0 },
    { safeModeCooldown: 100 }, { upgradeBlocked: 101 }, { downgradeTime: 35099 }]) {
    assert.equal(activate('entry', { controller: { ...controller, ...state } }), false)
  }
  assert.equal(activate('entry', { controller: { ...controller, safeMode: 100,
    safeModeCooldown: 99, upgradeBlocked: 100, downgradeTime: 35100 } }), true)
  assert.equal(JSON.stringify(room), before)
})

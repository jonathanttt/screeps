'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm')
const test = require('node:test')
const { compile, bundle, hash } = require('../build.cjs')
const { replace } = require('../deploy.cjs')
const { modules, manifest } = compile('W2N2')
function start({ name = 'W2N2', shard = 'shard3', own = true, paused = false, spawn = true } = {}) {
  const room = { name, controller: { my: own, level: 1 } }
  const Game = {
    time: 100,
    shard: { name: shard },
    rooms: { [name]: room },
    spawns: spawn ? { ArbitraryName: { my: true, room } } : {},
  }
  const ctx = {
    Game,
    Memory: { v13ePause: paused, untouched: 100 },
    module: { exports: {} },
    require: () => assert.fail('No intents expected'),
  }
  vm.runInNewContext(modules.main, ctx)
  ctx.module.exports.loop()
  assert.equal(ctx.Memory.untouched, 100)
  return ctx.Memory.v13eStatus
}
test('release is deterministic with no embedded private terrain', () => {
  assert.equal(compile('W2N2').manifest.version, manifest.version)
  const other = compile('E4S1')
  assert.notEqual(other.modules.main, modules.main)
  for (const k in modules) if (k !== 'main') assert.equal(other.modules[k], modules[k])
  assert.equal(other.manifest.version, manifest.version)
  assert.throws(() => compile('../scripts'))
  assert.throws(() => compile('W2N2', 'anything'))
  const sandbox = { module: { exports: {} }, Game: { shard: { name: 'unrelated' } } }
  vm.runInNewContext(bundle(modules), sandbox)
  sandbox.module.exports.loop()
})
test('shard, ownership and room guard', () => {
  for (const scenario of [{ name: 'W1N1' }, { shard: 'shard2' }, { own: false }, { spawn: false }])
    assert.equal(start(scenario), undefined)
})
test('pause persists and no module runs', () => assert.equal(start({ paused: true }).paused, true))
test('local publication never truncates or replaces an unknown file', (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'v13-test-'))
  const root = path.join(dir, 'mock')
  fs.mkdirSync(root)
  const main = path.join(root, 'main.js')
  t.after(() => {
    fs.unlinkSync(main)
    fs.rmdirSync(root)
    fs.rmdirSync(dir)
  })
  replace(root, 'main', 'old', null)
  assert.throws(() => replace(root, 'main', 'new', null))
  assert.throws(() => replace(root, 'main', 'new', hash('another edit')))
  assert.throws(() => replace(root, 'main', ' ', hash('old')))
  assert.equal(fs.readFileSync(main, 'utf8'), 'old')
  replace(root, 'main', 'new', hash('old'))
  assert.equal(fs.readFileSync(main, 'utf8'), 'new')
})

'use strict'
// The Steam directory is a live sync target. Never build there or erase files.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { hash, compile, bundle } = require('./build.cjs')
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha = (p) => hash(fs.readFileSync(p))
function validated(dir, run, expansion) {
  const m = read(path.join(dir, 'build.json'))
  const fresh = compile(m.home, m.shard)
  const files = m.format === 'bundle' ? { main: bundle(fresh.modules) } : fresh.modules
  assert.equal(m.version, fresh.manifest.version)
  assert.equal(hash(JSON.stringify(files)), m.transport)
  for (const [name, code] of Object.entries(files)) {
    assert(code.trim())
    assert.equal(sha(path.join(dir, name + '.js')), hash(code))
  }
  const result = read(run)
  assert.deepEqual(result.errors, [])
  assert.equal(result.home, m.home)
  assert.equal(result.shard, m.shard)
  assert.equal(result.stats.version, m.version)
  assert.deepEqual(
    result.modules,
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, hash(v)])),
  )
  assert(result.stats.tick >= 1500 && result.stats.homeHarvest > 0 && result.stats.upgrade > 0)
  if (result.mode === 'handover') {
    assert(result.handover.legacy > 0 && result.handover.legacy === result.handover.retained)
    assert(result.first.legacyHarvest && result.first.scout)
  }
  const x = read(expansion)
  assert.equal(x.mode, 'expansion')
  assert.equal(x.stats.version, m.version)
  assert.deepEqual(x.modules, compile(x.home, x.shard).manifest.files)
  assert.deepEqual(x.errors, [])
  assert(x.stats.remoteHarvest > 0 && x.stats.remoteDelivered > 0 && x.stats.reservedTicks > 0)
  assert.deepEqual(Object.keys(x.visits[x.rival]), ['scout'])
  return { m, files }
}
function replace(dir, name, code, expected) {
  assert(/^[a-z][a-z0-9]*$/.test(name))
  assert(code.trim())
  const dest = path.join(dir, name + '.js')
  const temp = path.join(path.dirname(dir), 'v13-' + require('node:crypto').randomUUID() + '.tmp')
  fs.writeFileSync(temp, code, { flag: 'wx' })
  try {
    assert.equal(sha(temp), hash(code))
    if (expected === null) {
      // New module, never replace an existing file.
      fs.linkSync(temp, dest)
    } else {
      assert(fs.lstatSync(dest).isFile())
      assert.equal(sha(dest), expected, 'Local content changed, aborting')
      fs.renameSync(temp, dest)
    }
    assert.equal(sha(dest), hash(code))
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp)
  }
}
function start() {
  const [action = 'status', folder, run, expansion, previous] = process.argv.slice(2)
  const dir = path.resolve(process.env.LOCALAPPDATA, 'Screeps/scripts/screeps.com/default')
  assert.equal(fs.realpathSync(dir).toLowerCase(), dir.toLowerCase())
  const main = path.join(dir, 'main.js')
  const list = () =>
    Object.fromEntries(
      fs
        .readdirSync(dir)
        .filter((n) => n.endsWith('.js'))
        .map((f) => {
          const p = path.join(dir, f)
          assert(fs.lstatSync(p).isFile())
          return [f.slice(0, -3), sha(p)]
        }),
    )
  const old = list()
  if (action === 'status') {
    console.log(old)
    return
  }
  const { m, files } = validated(folder, run, expansion)
  const wanted = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, hash(v)]))
  if (action === 'verify') {
    for (const k of Object.keys(wanted)) assert.equal(old[k], wanted[k], k)
    return console.log('Steam local files verified', m.version, m.home, m.format)
  }
  assert(['stage', 'activate', 'restore'].includes(action))
  assert(/^[a-f0-9]{64}$/.test(previous))
  const backupDir = path.join(__dirname, 'backups')
  fs.mkdirSync(backupDir, { recursive: true })
  const backup = path.join(backupDir, previous + '.js')
  if (action === 'restore') {
    assert.equal(old.main, wanted.main)
    assert.equal(sha(backup), previous)
    replace(dir, 'main', fs.readFileSync(backup, 'utf8'), wanted.main)
    return console.log('Previous entry restored. Verify in Console.')
  }
  assert.equal(old.main, previous, 'Existing entry changed, preserving it')
  assert(fs.statSync(main).size > 0)
  for (const k of Object.keys(old))
    if (k !== 'main') {
      if (m.format === 'bundle') assert.equal(old[k], m.files[k], k)
      else assert.equal(old[k], wanted[k], k)
    }
  if (!fs.existsSync(backup)) fs.copyFileSync(main, backup, fs.constants.COPYFILE_EXCL)
  assert.equal(sha(backup), previous)
  if (action === 'stage') {
    for (const k of Object.keys(files)) if (k !== 'main' && !old[k]) replace(dir, k, files[k], null)
    assert.equal(sha(main), previous)
  } else {
    for (const k of Object.keys(wanted)) if (k !== 'main') assert.equal(old[k], wanted[k], k)
    replace(dir, 'main', files.main, previous)
  }
  const receipt = {
    time: new Date().toISOString(),
    action,
    previous,
    version: m.version,
    home: m.home,
    format: m.format,
    files: list(),
  }
  fs.appendFileSync(path.join(backupDir, 'updates.jsonl'), JSON.stringify(receipt) + '\n')
  console.log(action, m.version, m.home, m.format, 'Check the active version in Console.')
}
if (require.main === module) start()
module.exports = { replace, validated }

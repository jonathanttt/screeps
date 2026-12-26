'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const hash = (data) => require('node:crypto').createHash('sha256').update(data).digest('hex')
function compile(home, shard = 'shard3') {
  assert(/^[WE]\d+[NS]\d+$/.test(home), 'Pass a room name')
  assert(/^shard\d+$/.test(shard))
  const source = path.join(__dirname, 'src')
  // Preserve the old module graph until a single atomic main.js switch.
  const alias = name => name === 'scale' ? 'u16scale' : ['adaptive','remote'].includes(name) ? 'u18' + name : name
  const stages = {}
  for (const file of fs
    .readdirSync(source)
    .filter((n) => n.endsWith('.js'))
    .sort()) {
    assert(/^[a-z][a-z0-9]*\.js$/.test(file))
    stages[alias(file.slice(0, -3))] = fs
      .readFileSync(path.join(source, file), 'utf8')
      .replaceAll('\r\n', '\n')
      .replace(/\brequire\(['"]([a-z0-9]+)['"]\)/g, (s, k) =>
        alias(k) === k ? s : "require('" + alias(k) + "')")
  }
  const modules = Object.fromEntries(Object.keys(stages).sort().map(k=>[k,stages[k]]))
  for (const [name, code] of Object.entries(modules)) {
    assert(code.trim().length, name + ' is empty')
    new vm.Script(code, { filename: name + '.js' })
    for (const [, key] of code.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g))
      assert(Object.hasOwn(modules, key), 'Missing module ' + key)
    // Permit only the two home defense intents in the actuator module.
    const checked = name === 'defense' ? code
      .replace('tower.attack(target)', '0')
      .replace('room.controller.activateSafeMode()', '0') : code
    assert(
      !/\.(attack|activateSafeMode|attackController|claimController|dismantle|destroy|suicide|unclaim|signController|rangedAttack|send|deal|notify)\s*\(/.test(
        checked,
      ),
    )
  }
  const version = '18bd-' + hash(JSON.stringify(modules)).slice(0, 10)
  modules.main = modules.main
    .replace('__HOME__', home)
    .replace('__VERSION__', version)
    .replace('__SHARD__', shard)
  const files = Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, hash(v)]))
  return { modules, manifest: { version, shard, home, files } }
}
// Optional single-file transport for clients that cannot synchronise a module set.
function bundle(modules) {
  const defs = Object.entries(modules)
    .filter(([key]) => key !== 'main')
    .map(([key, code]) => 'units.' + key + '=function(module,exports,require){\n' + code + '\n}')
    .join('\n')
  const output =
    "'use strict'\nconst units=Object.create(null), cache=Object.create(null)\n" +
    defs +
    '\nfunction resolve(name){ if(cache[name])return cache[name].exports; const m={exports:{}}; units[name](m,m.exports,resolve); cache[name]=m; return m.exports }\n' +
    '(function(module,require){\n' +
    modules.main +
    '\n})(module,resolve)\n'
  new vm.Script(output)
  return output
}
if (require.main === module) {
  const [home, dir = 'dist', shard = 'shard3', format = 'modules'] = process.argv.slice(2)
  const dest = path.resolve(dir)
  assert.equal(path.dirname(dest), __dirname)
  assert(/^dist[\w-]*$/.test(path.basename(dest)))
  const { modules, manifest } = compile(home, shard)
  const files = format === 'bundle' ? { main: bundle(modules) } : modules
  fs.mkdirSync(dest, { recursive: true })
  assert(!fs.lstatSync(dest).isSymbolicLink())
  for (const f of fs.readdirSync(dest))
    assert(f === 'build.json' || Object.hasOwn(files, f.slice(0, -3)), 'Unexpected stale file ' + f)
  for (const [k, s] of Object.entries(files)) fs.writeFileSync(path.join(dest, k + '.js'), s)
  fs.writeFileSync(
    path.join(dest, 'build.json'),
    JSON.stringify({ ...manifest, format, transport: hash(JSON.stringify(files)) }, null, 2) + '\n',
  )
  console.log(manifest.version, shard, home, format, Object.keys(files).length)
}
module.exports = { compile, hash, bundle }

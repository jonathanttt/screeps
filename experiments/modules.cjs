const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const baseline = '6c1800feaf041505ef5764cb521de64cdfb87982'
const root = path.resolve(__dirname, '..')

const v1 = path.join(root, 'legacy', 'v1')

// Read V0 directly from history, so comparisons never change the active checkout.
function loadModules(version) {
  assert(['original', 'logfix', 'v1'].includes(version))
  const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'})
  const current = version === 'v1'
  const entries = current ? fs.readdirSync(v1) : git('ls-tree', '--name-only', baseline).trim().split('\n')
  const modules = {}
  for (const file of entries.filter(f => f.endsWith('.js')).sort()) {
    modules[file.slice(0, -3)] = current
      ? fs.readFileSync(path.join(v1, file), 'utf8')
      : git('show', baseline + ':' + file)
  }
  if (version === 'logfix') {
    assert.equal(modules.main.match(/console\.error\(/g)?.length, 1)
    modules.main = modules.main.replace('console.error(', 'console.log(')
  }
  return modules
}
module.exports = {baseline, loadModules}

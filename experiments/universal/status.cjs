'use strict'
// node status.cjs — read-only check of the synced build and public room state.
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const receipt = require('./dist/build.json')
const { home, shard } = receipt
const sha = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const local = path.join(process.env.LOCALAPPDATA, 'Screeps/scripts/screeps.com/default')
const mismatches = () =>
  Object.entries(receipt.files)
    .filter(([name, expected]) => {
      try {
        return sha(path.join(local, name + '.js')) !== expected
      } catch {
        return true
      }
    })
    .map(([name]) => name)
async function check() {
  // The Steam client briefly truncates files on some focus changes.
  if (mismatches().length) await new Promise((resolve) => setTimeout(resolve, 1200))
  const changed = mismatches()
  if (changed.length) {
    process.exitCode = 1
    console.warn('Check Steam modules:', changed)
  } else console.log('Local files match', receipt.version)

  const res = await fetch(
    'https://screeps.com/api/game/room-objects?room=' +
      encodeURIComponent(home) +
      '&shard=' +
      encodeURIComponent(shard),
    {
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    },
  )
  if (!res.ok) throw Error('Room API returned HTTP ' + res.status)
  const { objects } = await res.json()
  if (!Array.isArray(objects)) throw Error('Room data unavailable')
  const spawn = objects.find(
    (o) => o.type === 'spawn' && o.user === objects.find((v) => v.type === 'controller')?.user,
  )
  const ctrl = objects.find((o) => o.type === 'controller')
  if (!spawn || !spawn.user || !ctrl || ctrl.user !== spawn.user)
    throw Error('Check Spawn and room ownership in Screeps')
  const units = objects.filter(
    (o) => o.type === 'creep' && o.user === spawn.user && o.name.startsWith('v13e-'),
  )
  console.log(
    shard + ' / ' + home,
    new Date().toISOString(),
    'RCL',
    ctrl.level,
    'progress',
    ctrl.progress || 0,
    'Spawn energy',
    spawn.store.energy,
    'spawning',
    spawn.spawning?.name || '-',
  )
  console.table(
    units.map((o) => ({
      name: o.name,
      x: o.x,
      y: o.y,
      energy: o.store?.energy || 0,
      spawning: !!o.spawning,
    })),
  )
  console.log(
    'For the active server version and last tick, enter JSON.stringify({now:Game.time,bot:Memory.v13eStatus}) in the room Console.',
  )
}
check().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})

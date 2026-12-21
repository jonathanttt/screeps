'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { modules } = require('../build.cjs').compile('E53N17', 'shard3')

// Exercise the compiled WORLD entry point so no alternate scheduler can
// overwrite the evacuation intent or issue a second spawn order.
function exercise(war) {
  const calls = []
  const room = { name: 'E53N17', controller: { my:true, level:5, progress:40 },
    energyAvailable:400, energyCapacityAvailable:700 }
  const sp = { room, name:'Spawn1', my:true }
  const creep = (memory, name=room.name) => ({ room:{name}, memory })
  const local = creep({ role:'m' })
  const remote = creep({ role:'rc', remote:true }, 'E53N18')
  const returning = creep({ role:'rc', remote:true, evacHome:room.name }, 'E53N18')
  const crew = [local, remote, returning]
  const plan = { coords:[[[3,2]]], routes:[,,,,[1]], steps:[,,,,12] }
  const defense = { status:{ threats:1 } }
  const memory = { v13e:{ remoteStatus:{ phase:'mining', target:'E53N18', delivered:550 } } }
  const mock = {
    defense: { run() { calls.push('defense'); return defense } },
    colony: { begin(){}, crew:()=>crew },
    planner: { get:()=>plan },
    wartime: { run(s,p,c,d) {
      assert.equal(s,sp); assert.equal(p,plan); assert.equal(c,crew); assert.equal(d,defense)
      calls.push('war')
      return war
    } },
    u18adaptive: { loop(s,p,c,d,w) {
      assert.equal(w,war); assert.equal(c.length,1); assert.equal(c[0],local)
      calls.push('local')
    } },
    u18remote: { run(s,p,c) {
      assert.deepEqual(c,[local,remote])
      calls.push('remote')
    } },
  }
  const ctx = { module:{exports:{}}, Game:{ time:24, rooms:{E53N17:room}, shard:{name:'shard3'},
    spawns:{Spawn1:sp}, cpu:{getUsed:()=>3} }, Memory:memory, require:key=>mock[key] }
  vm.runInNewContext(modules.main, ctx)
  ctx.module.exports.loop()
  const status = memory.v13eStatus
  assert.equal(status.ok,true,status.error)
  assert.equal(status.wartime,war)
  assert.equal(status.remote.delivered,550)
  assert.equal(memory.v13e.remoteStatus.phase,'mining')
  return {calls, status}
}
test('evacuation preserves defense but freezes local and frontier dispatch',()=>{
  const {calls,status} = exercise({pause:true})
  assert.deepEqual(calls, ['defense','war'])
  assert.equal(status.remote.phase,'hold')
})
test('restart and frontier hold keep the base running with a single spawn queue',()=>{
  for (const policy of [{restart:true}, {blockRemote:true}]) {
    assert.deepEqual(exercise(policy).calls,['defense','war','local'])
  }
})
test('protected or peaceful rooms resume ordinary work without dispatching evacuees twice',()=>{
  const {calls,status}=exercise({pause:false,blockRemote:false,restart:false})
  assert.deepEqual(calls,['defense','war','local','remote'])
  assert.equal(status.remote.phase,'mining')
})

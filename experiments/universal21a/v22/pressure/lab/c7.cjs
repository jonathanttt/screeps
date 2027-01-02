'use strict'
// Reproduce the tested Surplus module graph. No UI, Steam or API side effects.
const assert=require('node:assert/strict')
const {compile,hash}=require('./base.cjs')
function release(){
  const base=compile(),modules=require('./surplus.cjs').apply(base.modules)
  // An observer in one spoke must get back to the hub before inspecting
  // another spoke. Failing to cross from the wrong room says nothing about
  // the destination's exit. Keep fresh vision until the first miner leaves.
  const mark="      if (explore && c.room.name !== explore) {"
  assert.equal(modules.u18remote.split(mark).length,2)
  modules.u18remote=modules.u18remote.replace(mark,`      if(second && c.room.name===second && !partners.some(p=>p.memory.role==='rm') &&
         ready && (sp.room.storage?.store[E]||0)>=1800){
        if(m.watchRoom!==second){ m.watchRoom=second; m.watchStart=now }
        if(now-m.watchStart<180){
          if(isEdge(c.pos))walk(c,pos(second,aux.source.post),1)
          continue
        }
      } else { delete m.watchRoom; delete m.watchStart }
      if(explore && c.room.name!==home && !rooms[explore].path?.includes(c.room.name)){
        homeward(c,sp)
        continue
      }
`+mark)
  const version='18c7-'+hash(JSON.stringify(modules)).slice(0,10)
  assert.equal(modules.main.split(base.manifest.version).length,2)
  modules.main=modules.main.replace(base.manifest.version,version)
  for(const [k,s] of Object.entries(modules)){
    new Function('module','require',s)
    for(const [,dep] of s.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g))assert(Object.hasOwn(modules,dep),dep)
    if(s!==base.modules[k]){
      assert(['main','territory','sustain','frontier','u18remote'].includes(k))
      assert(!/\.(attack|activateSafeMode|attackController|claimController|dismantle|destroy|suicide|unclaim|signController|rangedAttack|send|deal|notify)\s*\(/.test(s))
    }
  }
  return {modules,version}
}
module.exports={release}

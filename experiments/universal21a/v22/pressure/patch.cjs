'use strict'
// Research-only ablation. No live directory writes, account or deployment code.
const assert = require('node:assert/strict')
function targets(level, available, storage, safe, cooldown, enemies) {
  if (level < 6 || storage === null) return {tower:250, reserve:Math.max(1800,4*available)}
  // A safe-mode charge cannot help until the cooldown is over.
  const exposed = safe < 1500 && (cooldown > safe || enemies)
  const target = exposed ? 800 : 500
  const affordable = storage >= 1800 ? target : storage >= 900 ? 400 : 250
  return {tower:affordable, reserve:Math.max(exposed ? 7000 : 4500, 4*available)}
}
function apply(base,refillOnly=false) {
  const m = {...base}
  function edit(key,old,next) {
    assert.equal(m[key].split(old).length,2,'ambiguous patch '+key+' '+old)
    m[key]=m[key].replace(old,()=>next)
  }
  const target = '('+targets.toString()+')(room.controller.level,room.energyCapacityAvailable,'+
    'room.storage?.my ? room.storage.store[E] : null,room.controller.safeMode||0,'+
    'room.controller.safeModeCooldown||0,attackers.length)'
  edit('defense','  status.reason = plan.reason',
    '  const guard = '+target+'\n'+
    '  status.reserve = guard.reserve\n  status.towerTarget = guard.tower\n'+
    '  if (guard.tower>250) plan.refill = towers.filter(t=>t.store[E]<guard.tower)\n'+
    '    .sort((a,b)=>a.store[E]-b.store[E]).map(t=>({id:t.id,need:guard.tower-t.store[E]}))\n'+
    '  status.reason = plan.reason')
  // A ready tower can wait for succession. A low one may take a single
  // delivery even if one Extension is still empty. Leave 650 spawn energy.
  edit('defense','if (!urgent && (need > 0 || sp.room.energyAvailable < 300)) return',
    'if (!urgent && (need > 0 || sp.room.energyAvailable < 300) &&\n'+
    '      !(defense.status.towerTarget>250 && sp.room.energyAvailable>=650 && tower.store[E]<400)) return')
  edit('wartime','defense.refill.find(r => r.tower.store[E] < 100 &&',
    'defense.refill.find(r => r.tower.store[E] < (defense.status.towerTarget>250 ? 250 : 100) &&')
  if(refillOnly)return m
  edit('sustain','return Math.max(1800, 4 * room.energyCapacityAvailable)',
    'return Memory.v13eStatus?.defense?.reserve || Math.max(1800, 4 * room.energyCapacityAvailable)')
  // Preserve the protected delivery. Divert at most one extra load per 100
  // ticks when a tower is exposed and the room has already refilled.
  edit('u18adaptive','(!available.length || (m.dock == null && assigned.reduce',
    '(!available.length || (defense?.status?.towerTarget>250 && Game.time-(Memory.v13e.savedAt||0)>=100 &&\n'+
    '            vault.store[E]<defense.status.reserve && workers.length && m.dock==null) || (m.dock == null && assigned.reduce')
  edit('u18adaptive','if (tr.pos.isNearTo(vault)) tr.transfer(vault, E)',
    'if (tr.pos.isNearTo(vault)) { if (tr.transfer(vault,E)===OK) Memory.v13e.savedAt=Game.time }')
  return m
}
module.exports={targets,apply}

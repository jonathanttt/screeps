'use strict'
const assert = require('node:assert/strict')
const raid = require('./raid-units.json')
module.exports = (result, w, bot, home, C) => {
  const safe = result.mode === 'safe'
  result.dest = home
  const b = result.battle = { level:5, entry:[28,0], initialTowers:0, shots:0, transferred:0, losses:0 }
  let attacker
  const fallen = new Set()
  return async (tick, status, all, events) => {
    const room = all.filter(o => o.room === home)
    const towers = room.filter(o => o.type === 'tower' && o.user === bot.id)
    const site = room.find(o => o.type === 'constructionSite' && o.structureType === 'tower')
    const ctrl = room.find(o => o.type === 'controller')
    const enemies = room.filter(o => o.type === 'creep' && o.user === '2')
    const soldier = enemies.find(o=>o.name==='invader_test_0')
    if (soldier) attacker = soldier._id
    if (b.attack && tick >= b.attack) {
      for (const o of room.filter(o=>o.type==='tombstone' && o.deathTime>=b.attack)) {
        if (o.user===bot.id && o.creepTicksToLive>1) fallen.add(o.creepId)
        if (o.creepId===attacker && o.creepTicksToLive>0) b.killConfirmed = true
      }
      b.losses = fallen.size
    }
    const d = status.defense
    assert(d && status.ok)
    const bank = towers.map(t => t.store?.energy || 0)
    if (site) b.firstSite ??= tick
    if (towers.length) b.firstTower ??= tick
    if (towers.length === 2) b.secondTower ??= tick
    for (const event of events) {
      if (event.event === C.EVENT_TRANSFER && towers.some(t => t._id === event.data.targetId))
        b.transferred += event.data.amount
      if (event.event === C.EVENT_ATTACK && towers.some(t => t._id === event.objectId))
        b.shots++
    }
    if (tick % 250 === 0 || d.shots.length || d.safeModeCode != null || tick === 1 || tick === b.attack) {
      const frame = {tick, bank, progress:site?.progress, roles:status.roles, pool:status.energy,
        threats:d.threats, shots:d.shots.length, safe:ctrl.safeMode > tick, reason:d.reason,
        enemies:enemies.map(o=>[o.name,o.hits])}
      result.frames.push(frame)
      if (tick % 500 === 0) console.log(JSON.stringify(frame))
    }
    if (!b.attack && (safe ? tick === 2 : bank.length === 2 && bank.every(x=>x>=250))) {
      b.attack = tick + 1
      b.towers = towers.map(o=>[o.x,o.y,o.store.energy])
      console.log('Encounter', b.attack, b.towers)
      for (const [i,{x,y,parts}] of raid.entries()) {
        const at = safe ? [15+i,23] : [x,y]
        assert(!room.some(o=>o.type==='creep' && o.x===at[0] && o.y===at[1]))
        await w.addRoomObject(home,'creep',...at,{name:'invader_test_'+i,user:'2',
          body:parts.map(type=>({type,hits:100})),hits:5000,hitsMax:5000,
          ageTime:tick+1500,store:{},storeCapacity:0,spawning:false,fatigue:0,actionLog:{}})
      }
    } else if (b.attack) {
      if (d.safeModeCode === C.OK) b.request ??= tick
      if (ctrl.safeMode > tick && ctrl.safeModeAvailable === 3) b.protected ??= tick
      if (enemies.some(o=>o.name==='invader_test_0')) b.attackerSeen = true
      else if (b.attackerSeen) b.attackerGone ??= tick
      if (safe && b.protected && tick >= b.attack + 2) {
        assert.equal(b.request,b.attack)
        assert.equal(towers.length,0)
        return true
      }
      if (!safe && b.attackerGone && b.shots > 0 && !enemies.length &&
          bank.length === 2 && bank.every(n=>n>=250)) {
        assert(b.firstSite && b.secondTower && b.transferred >= 500 + b.shots*10)
        assert(!b.protected)
        assert(b.killConfirmed, 'Attacker must leave a non-expiry tombstone')
        b.restored = tick
        return true
      }
      if (tick > b.attack + 500) throw Error('Raid outcome '+JSON.stringify(b))
    }
    return false
  }
}

'use strict'
// Separate experiment. Only allow the home loop when towers have actually
// accepted shots and the armed group is still out of intercept range.
const assert = require('node:assert/strict')
function clear(attackers, positions, shots) {
  if (shots < 2 || !attackers.length || !positions.length) return false
  return attackers.every(h => positions.every(p =>
    Math.max(Math.abs(p.x - h.pos.x),Math.abs(p.y - h.pos.y)) > 7))
}
function apply(base) {
  const m = require('./patch.cjs').apply(base)
  const marker = "  if (!v.war && !attack) return status"
  assert.equal(m.wartime.split(marker).length, 2)
  m.wartime=m.wartime.replace(marker, `  if (attack && !v.war && room.controller.level >= 6) {
    const positions = crew.filter(c=>c.room.name===room.name).map(c=>c.pos)
    for(const s of room.find(FIND_MY_STRUCTURES))positions.push(s.pos)
    positions.push(room.controller.pos)
    if ((${clear.toString()})(defense.attackers,positions,defense.status.shots.filter(s=>s.code===OK).length)) {
      status.phase='contain'
      status.blockRemote=true
      return status
    }
  }
` + marker)
  return m
}
module.exports={apply,clear}

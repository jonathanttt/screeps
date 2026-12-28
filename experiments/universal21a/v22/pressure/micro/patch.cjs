'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function apply(base,route=true,entry='main') {
  const m=require('../tower.cjs').apply(base)
  for(const key of ['commands','tactics'])m[key]=fs.readFileSync(path.join(__dirname,key+'.js'),'utf8').replaceAll('\r\n','\n')
  if(route) {
    m.exitPlan=fs.readFileSync(path.join(__dirname,'exit.js'),'utf8').replaceAll('\r\n','\n')
    m.commands=m.commands.replace("    if(order.order==='work'){",`    if(c.room.name!==sp.room.name && c.memory.remote && c.memory.role!=='scout'){
      const threats=Object.values(memory.last).filter(h=>h.room===c.room.name)
      if(threats.length){
        const enemies=c.room.find(FIND_HOSTILE_CREEPS).filter(h=>memory.last[h.id]).map(h=>({
          id:h.id,pos:h.pos,reach:h.getActiveBodyparts(RANGED_ATTACK)?3:1
        }))
        const grid=grids[c.room.name]||(grids[c.room.name]=map(c.room))
        if(require('exitPlan').withdraw(c,enemies,order,grid,sp.room.name))continue
      }
    }
    if(order.order==='work'){`)
  }
  const marker='  if (!v.war && !attack) return status'
  assert.equal(m.wartime.split(marker).length,2)
  m.wartime=m.wartime.replace(marker,`  if (attack && !v.war && require('commands').screen(sp,defense.attackers,defense.status.shots)) {
    status.phase='screen'
    status.blockRemote=true
    return status
  }
`+marker)
  const spot='    status.ok = true'
  assert.equal(m[entry].split(spot).length,2)
  m[entry]=m[entry].replace(spot,"    require('commands').finish(spawn,defense,war)\n"+spot)
  return m
}
module.exports={apply}

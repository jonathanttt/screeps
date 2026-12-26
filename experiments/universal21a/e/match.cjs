'use strict'
const base=require('../d/match.cjs'),assert=require('node:assert/strict')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
const locked=['u18remote','dock','territory','expansion','transit']
function match(seed,rotation,variant){
  const patrol=['P','R','T'].includes(variant)
  if(!patrol&&!['D','E'].includes(variant))throw Error('Unsupported variant')
  const r=base.match(seed,rotation,'D'),k=r.candidate
  const before={...r.modules[k]}
  if(variant!=='D'){
    r.modules[k]=require('./policy.cjs').install(r.modules[k])
    r.players[k].hash=hash(r.modules[k])
    assert.notEqual(r.players[k].hash,hash(before))
  }
  const remote=locked.map(key=>{
    assert.equal(typeof before[key],'string')
    assert.equal(before[key],r.modules[k][key],key+' changed')
    return before[key]
  })
  r.remoteHash=hash(remote)
  if(patrol){
    const attacker=r.players.findIndex(p=>p.version==='V18.C')
    const victim=variant==='T'?r.players.findIndex(p=>p.version==='V10'):k
    const homes=r.players.map(p=>p.room),names=r.world.rooms
    const places=base.adjacent(homes[victim]).filter(h=>!homes.includes(h)).map(h=>names[h])
    require('../c/patrol.cjs').install(r.modules[attacker],places,['West','East','North'][victim],homes.map(h=>names[h]))
    r.players[attacker].hash=hash(r.modules[attacker])
    r.pressure=true
    r.victim=victim
    if(variant==='R'){
      // Separate stress control only. Suppress the warning for one ordinary
      // melee patrol, leaving qualification, transport and base defense alone.
      const hook='if(!foes.length){delete info.alarm;continue}'
      assert.equal(r.modules[k].u18remote.split(hook).length,2)
      r.modules[k].u18remote=r.modules[k].u18remote.replace(hook,'if(!foes.length||patrol(foes)){delete info.alarm;continue}')
      r.players[k].hash=hash(r.modules[k])
      r.remoteHash=hash(locked.map(key=>r.modules[k][key]))
    }
  }
  return r
}
module.exports={...base,match,locked}

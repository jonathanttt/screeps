'use strict'
const fs=require('node:fs')
const assert=require('node:assert/strict')
const path=require('node:path')

// A = conservative neutral production, 700 energy ceiling.
// B = capital-intensive protected expansion, 1000 at RCL4.
// Both receive only the original P sandbox and no fixture data.
function apply(modules,variant) {
  if(variant==='D')return require('./economy').apply(apply(modules,'A'))
  if(variant==='C')return require('./strategy/recover.cjs').apply(apply(modules,'A'))
  assert(['A','B'].includes(variant))
  const m={...modules,desk:fs.readFileSync(path.join(__dirname,'strategy/desk.js'),'utf8').replaceAll('\r\n','\n')}
  const deep=variant==='B'
  function patch(key,needle,code) {
    assert.equal(m[key].split(needle).length,2,key+' missing or ambiguous hook '+needle)
    m[key]=m[key].replace(needle,()=>code)
  }
  for(const prefix of ['', 'he_']) {
    const infra=prefix+'infra',remote=prefix+'u18remote'
    patch(infra,'const capacity = level >= 6 ? 8 : level >= 3 ? 7 : level === 2 ? 5 : 0',
      "const capacity = require('desk').growth(level,"+deep+")")
    // Builders previously required a full room even while the bank
    // declined to request that much. Keep a local production floor instead.
    patch(infra,'sp.room.energyAvailable < sp.room.energyCapacityAvailable ||',
      'sp.room.energyAvailable < Math.min(650,sp.room.energyCapacityAvailable) ||')
    patch(infra,'(sp.room.energyAvailable >= sp.room.energyCapacityAvailable ||',
      '(sp.room.energyAvailable >= Math.min(650,sp.room.energyCapacityAvailable) ||')
    patch(infra,'const target = towerSite || ext || (stable && vaultSite)',
      "const target = towerSite || ext || (stable && vaultSite)\n  if (target && !state.hold) require('leanBank').bid(Math.min(650,room.energyCapacityAvailable))")
    patch(prefix+'u16scale',
      'const target=Math.max(14,Math.min(22,Math.ceil((policy.metrics?.home||18)+(policy.metrics?.inbound||0)-6)))',
      "const target=require('desk').workforce(policy.metrics,economy.current()?.rate)")
    patch(remote,'if(ready&&!recall&&!info.until&&reach&&room&&info.back>0&&state.delivered>state.reinvest){',
      "if(ready&&!recall&&!info.until&&reach&&room&&state.delivered>state.reinvest&&require('desk').portfolio("+deep+",info,all,guard,power,now)){")
    patch(remote,'if(!ready||recall||sp.spawning||v.lastSpawn===now',
      'if(j.coverBid||!ready||recall||sp.spawning||v.lastSpawn===now')
  }

  patch('block','const m=c.memory,old=book[m.target]',
    "require('desk').medic(c,force)\n   const m=c.memory,old=book[m.target]")
  patch('block','if(clients.some(q=>range(q)<=3))status.protected++',
    "if(clients.some(q=>range(q)<=3))status.protected++\n   if(require('desk').regroup(c,live.enemies)){status.retreats++;continue}")
  patch('block','const count=Math.min(Math.floor(sp.room.energyCapacityAvailable/200),next?.danger||next?.retaliate?3:2)',
    "const {r:count,h:healers}=require('desk').corps(sp.room.energyCapacityAvailable,!!(next?.danger||next?.retaliate))")
  patch('block','const armor=shield(next,visible[dest]?.clients.length,sp.room.energyCapacityAvailable)',
    'const armor=healers?0:shield(next,visible[dest]?.clients.length,sp.room.energyCapacityAvailable)')
  patch('block','const cost=next?count*200+armor*60:50',
    'const cost=next?count*200+healers*300+armor*60:50')
  patch('block','...Array(count+armor).fill(MOVE),...Array(count).fill(RANGED_ATTACK)',
    '...Array(count+healers+armor).fill(MOVE),...Array(count).fill(RANGED_ATTACK),...Array(healers).fill(HEAL)')
  // No debit against a smaller investment quote. An independent threat
  // claim still funds a defense even when the separate package is too small.
  patch('block','if(next?.funded&&cost>Memory.pInfra.requests[dest].cost)return',
    'if(next?.funded&&cost>Memory.pInfra.requests[dest].cost){if(!next.danger)return; next.funded=false}')
  // Temporarily protect a high-cost purchase against a queue of cheaper
  // jobs. Never mask the existing home and succession checks above it.
  patch('block','if(sp.room.energyAvailable<cost)return',
    `if(sp.room.energyAvailable<cost){
   if(next && healers && (next.danger || !force.length)) {
     const q=Memory.squadBid||(Memory.squadBid={at:now})
     if(now-q.at>=150)q.at=now
     if(now-q.at<70){s.j.coverBid=true; s.j.hold=true;s.j.reserve=cost}
   }
   return
 }`)
  return m
}
module.exports={apply}

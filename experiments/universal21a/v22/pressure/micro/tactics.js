'use strict'

// One plan per tick, before issuing movement. Only scalar enemy positions
// survive in memory. All ranges are local Chebyshev distances.
const dist = (a,b) => Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y))
function stats(c) {
  let attack=0, ranged=0, heal=0, distantHeal=0, move=0, mass=0
  const cargo=c.store?.getUsedCapacity?.() ?? c.store?.energy ?? 0
  let carried=cargo
  for (const p of c.body || []) {
    const type=p.type
    const boost=p.boost && typeof BOOSTS!=='undefined' ? BOOSTS[type]?.[p.boost] : null
    if (type==='carry') {
      if (carried>0 && p.hits!==0) { mass++; carried-=50*(boost?.capacity||1) }
    } else if (type!=='move') mass++
    if (p.hits===0) continue
    if (type==='attack') attack+=30*(boost?.attack||1)
    if (type==='ranged_attack') ranged+=10*(boost?.rangedAttack||1)
    if (type==='move') move+=boost?.fatigue||1
    if (type==='heal') {
      heal+=12*(boost?.heal||1)
      distantHeal+=4*(boost?.rangedHeal||1)
    }
  }
  const recovery=move ? Math.ceil((c.fatigue||0)/(2*move)) : Infinity
  return {attack,ranged,reach:ranged?3:attack?1:0,heal,distantHeal,cargo,move,recovery,
    pace:move ? Math.max(1,Math.ceil(mass/move)) : Infinity}
}

// Estimate repeated volleys at current positions. Never count an empty,
// inactive or differently assigned tower, or extrapolate through boosted TOUGH.
function killTime(enemy, group, towers, shots) {
  if (!towers.length || !Number.isFinite(enemy.hits) ||
      enemy.body.some(p=>p.hits!==0 && p.type==='tough' && p.boost)) return null
  const ready=[]
  for (const tower of towers) {
    if (shots && !shots.some(s=>s.code===0 && s.id===tower.id && s.targetId===enemy.id)) continue
    const range=dist(tower.pos,enemy.pos)
    const damage=600-30*(Math.min(20,Math.max(5,range))-5)
    ready.push({damage,ammo:Math.floor(tower.store.energy/10)})
  }
  if (!ready.length) return null
  let heal=0
  for (const h of group) {
    const range=dist(h.pos,enemy.pos)
    heal+=range<=1?h.heal:range<=3?h.distantHeal:0
  }
  let hp=enemy.hits
  for (let t=1;t<=100;t++) {
    let net=-heal
    for (const tower of ready) if (tower.ammo>=t) net+=tower.damage
    if (net<=0) return null
    hp-=net
    if (hp<=0) return t
  }
  return null
}

function inspect(room,memory,previous,current) {
  if (!room || room.controller?.my && room.controller.safeMode>0) return []
  const group=room.find(FIND_HOSTILE_CREEPS)
    .filter(c=>!c.my && !c.spawning && !memory.allies?.includes(c.owner?.username))
    .map(c=>({id:c.id,pos:c.pos,hits:c.hits,body:c.body,...stats(c)}))
  const threats=group.filter(h=>h.reach)
  if (!threats.length) return threats
  const shots=memory.shots || (threats.length===1?null:[])
  const towers=room.controller?.my ? room.find(FIND_MY_STRUCTURES)
    .filter(t=>t.structureType==='tower' && t.store?.energy>=10 && (!t.isActive || t.isActive())) : []
  for (const h of threats) {
    h.kill=killTime(h,group,towers,shots)
    const old=previous[h.id]
    h.last=old?.room===room.name ? old : null
    current[h.id]={room:room.name,x:h.pos.x,y:h.pos.y}
  }
  return threats
}

function individual(c,room,threats) {
  const work={order:'work',reason:'clear',room}
  if (!threats?.length || c.spawning) return work
  const self=stats(c), close=[], dangers=[]
  let immediate=0, covered=null
  for (const h of threats) {
    const range=dist(c.pos,h.pos), gap=Math.max(0,range-h.reach)
    // Project against the current tile, independently of our own motion.
    const closing=h.last ? Math.sign(dist(c.pos,h.last)-range) : 0
    const impact=gap ? gap+h.recovery : 0
    const damage=h.ranged+(range<=1 || !h.ranged ? h.attack : 0)
    if (impact===0) immediate+=damage
    const radius=h.reach+1+Number(closing>0)+Number(self.cargo>0)+Number(self.pace>1)+Number(damage>=c.hits)
    dangers.push({id:h.id,x:h.pos.x,y:h.pos.y,radius})
    const margin=1+Number(self.cargo>0)+Number(self.pace>1)+Number(damage>=c.hits)
      +closing+Math.min(3,self.recovery)
    if (impact>Math.max(1,margin)) continue
    // The enemy may still attack on a lethal volley. Allow for both units
    // closing together, and only entrust the tile to earlier tower kills.
    if (h.kill!==null && h.kill<Math.ceil(impact/2)) {
      covered={...work,reason:"tower-cover",target:h.id,x:h.pos.x,y:h.pos.y,range,reach:h.reach,
        impact,damage,closing,kill:h.kill,cargo:self.cargo}
      continue
    }
    close.push({target:h.id,x:h.pos.x,y:h.pos.y,range,reach:h.reach,impact,damage,
      closing,kill:h.kill,cargo:self.cargo})
  }
  if (!close.length) return covered || work
  close.sort((a,b)=>a.impact-b.impact || b.damage-a.damage || a.range-b.range ||
    (a.target<b.target?-1:a.target>b.target?1:0))
  const danger=close[0], info={...danger,room,dangers,immediate}
  if (self.reach && danger.range<=self.reach && (immediate<c.hits || !self.move || self.recovery))
    return {...info,order:'fight',reason:'in-range'}
  if (!self.move || self.recovery)
    return {...info,order:'hold',reason:self.move?'fatigue':'immobile'}
  return {...info,order:'flee',reason:immediate?'fire':self.cargo?'cargo':
    danger.closing>0?'closing':'intercept'}
}

function plan(creeps,rooms,memory={}) {
  const now=typeof Game!=='undefined' ? Game.time : (memory.tick||0)+1
  const previous=memory.tick===now-1 ? memory.last||{} : {}
  const last={}, seen={}, byName=Object.create(null)
  const counts={work:0,flee:0,hold:0,fight:0}
  for (const c of Object.values(creeps)) {
    if (c.my===false) continue
    const room=c.pos.roomName || c.room.name
    if (!seen[room]) seen[room]=inspect(rooms[room],memory,previous,last)
    const intent=individual(c,room,seen[room])
    byName[c.name]=intent
    counts[intent.order]++
  }
  memory.last=last
  memory.tick=now
  return {byName,counts}
}
module.exports={plan}

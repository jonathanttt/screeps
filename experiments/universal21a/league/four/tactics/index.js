'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const recovery = require('../../strategy/recover.cjs')

// Input is a fresh B build. Never modify its dictionary or alter the match
// harness. Both production phases share the same movement and staffing rules.
function apply(modules) {
  const m = recovery.apply(modules)
  assert(!m.lanes)
  m.lanes = fs.readFileSync(path.join(__dirname,'lanes.js'),'utf8').replaceAll('\r\n','\n')
  function patch(key,before,after) {
    assert.equal(m[key].split(before).length,2,key+' ambiguous hook '+before)
    m[key]=m[key].replace(before,()=>after)
  }
  for (const key of ['u18remote','he_u18remote']) {
    patch(key,'steps: r.path.length,',`steps: r.path.length,
      legs: info.path?.length === 3 ? require('lanes').crossings(r.path,sp.pos) : undefined,`)
    patch(key,'if (goal !== to || path && at > 0 && at < path.length - 1) hint = null',
      `if (path?.length === 3) hint = require('lanes').gate(c,Memory.v13e.outposts.rooms[c.memory.target],goal)
  else if (goal !== to || path && at > 0 && at < path.length - 1) hint = null`)
    patch(key,'const payload=pairs*50\n   const cargo=d.capacity+payload*pending.filter(c=>c.memory.role===\'rc\').length',
      `const cargo=d.capacity+pending.reduce((v,c)=>v+(c.memory.role==='rc'?c.store.getCapacity(E):0),0)
   const orderSize=require('lanes').size(pairs,d,cargo,j.due==='rc'&&j.line===src.id)
   const carrier=orderSize===pairs?car:[...Array(orderSize).fill(CARRY),...Array(orderSize).fill(MOVE)]
   const payload=orderSize*50`)
    patch(key,'truck:cost(car),payload','truck:cost(carrier),payload')
    patch(key,'scale(d,cargo,pairs,j.work','scale(d,cargo,orderSize,j.work')
    patch(key,"'scale',car,q.scale","'scale',carrier,q.scale")
    patch(key,'const offer=choose(bids,',
      `s.reassigned=recall?0:require('lanes').rotate(home,units,groups,fleet,bids,E)
 const offer=choose(bids,`)
    const start= m[key].indexOf('   if(c.room.name===home&&!c.store[E]&&!recall&&c.ticksToLive>180){')
    const end= m[key].indexOf('   continue\n  }\n  delete m.withdrawn',start)
    assert(start>0&&end>start)
    patch(key,m[key].slice(start,end),'')
  }
  // A marching guard can still shoot a threat to the supply corridor.
  // Keep the original movement order to avoid chasing a decoy in transit.
  patch('block','if(travel(c,m.target))continue',
    `if(c.room.name!==m.target){
     const lane=visible[c.room.name]
     if(lane?.clients.length){
       const threats=lane.enemies.filter(x=>power(x)&&lane.clients.some(q=>q.pos.getRangeTo(x)<=5))
       const hit=require('lanes').focus(c,threats,force,x=>power(x)*100)
       if(hit&&c.rangedAttack(hit)===OK)status.shots++
     }
   }
   if(travel(c,m.target))continue`)
  patch('block','const shot=targets.find(x=>range(x)<=3)',
    "const shot=require('lanes').focus(c,targets,force,score)")
  return m
}
module.exports={apply}

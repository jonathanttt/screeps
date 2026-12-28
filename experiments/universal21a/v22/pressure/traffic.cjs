'use strict'
const assert=require('node:assert/strict')
// Measure completed movement, independent of the requested action. Only a
// near-immediate empty return to home can interrupt the next dispatch.
function reentry(m,now,home,room,onEdge,cargo,delay){
  const changed=m.borderRoom!==room
  if(changed){
    if(room===home&&onEdge&&!cargo&&m.borderRoom===m.target&&m.departedFor===m.target&&
        now-m.departedAt<=3&&m.borderTick===now-1){
      m.yieldUntil=now+delay
      m.yieldRoom=m.target
      delete m._move
    }
    if(room===m.target&&onEdge&&m.borderRoom===home&&m.borderTick===now-1){
      m.departedAt=now
      m.departedFor=m.target
    }else{
      delete m.departedAt
      delete m.departedFor
    }
    m.borderRoom=room
  }
  m.borderTick=now
  return !cargo&&room===home&&m.yieldRoom===m.target&&now<m.yieldUntil
}
function apply(base,delay){
  assert([4,20].includes(delay))
  const out={...base}
  for(const key of ['u18remote','he_u18remote']){
    const anchor='  if(unsafeExit)m.heldAt=now'
    assert.equal(out[key].split(anchor).length,2)
    out[key]=out[key].replace(anchor,`  const yieldExit=m.role==='rc'&&(${reentry})(m,now,home,c.room.name,isEdge(c.pos),c.store[E],${delay})
  if(yieldExit&&!unsafeExit)m.yieldAt=now
${anchor}`).replace('||unsafeExit||l.avoid','||unsafeExit||yieldExit||l.avoid')
    assert(out[key].includes('||yieldExit||l.avoid'))
  }
  const mark='if(c.memory.heldAt===Game.time){'
  assert.equal(out.commands.split(mark).length,2)
  out.commands=out.commands.replace(mark,`if(c.memory.yieldAt===Game.time){
        order.reason='yield-exit'
        order.action='retreat'
      }
      else ${mark}`)
  return out
}
module.exports={apply,reentry}

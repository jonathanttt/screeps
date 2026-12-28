'use strict'
const assert=require('node:assert/strict')
// Positions are plain data. Clear a contact on the next visible sweep.
// Expire stale intel if every observer left. Keep unrelated exits open.
function observe(enemies,allies,melee,ranged){
  const cells=[]
  for(const c of enemies){
    if(c.spawning||allies.includes(c.owner?.username))continue
    const reach=c.getActiveBodyparts(ranged)?5:c.getActiveBodyparts(melee)?2:0
    if(reach)cells.push([c.pos.x,c.pos.y,reach])
  }
  return cells
}
function blocked(now,info,landing,p,role){
  if(!['rc','rm','rv'].includes(role)||info.path?.length!==2||!landing||
      !info.fire?.length||now-info.seen>=45)return false
  const [x,y]=landing
  // A truck may have escaped through a different tile than its planned exit.
  const across=x===0&&p.x===49||x===49&&p.x===0
  const vertical=y===0&&p.y===49||y===49&&p.y===0
  return info.fire.some(([a,b,r])=>Math.max(Math.abs(a-x),Math.abs(b-y))<=r||
    across&&Math.max(Math.abs(a-x),Math.abs(b-p.y))<=r||
    vertical&&Math.max(Math.abs(a-p.x),Math.abs(b-y))<=r)
}
function apply(alert){
  const m={...alert}
  function inject(name,from,to){
    assert.equal(m[name].split(from).length,2,name+' '+from)
    m[name]=m[name].replace(from,()=>to)
  }
  for(const name of ['u18remote','he_u18remote']){
    inject(name,'    i.threat=power',`    i.threat=power
    const friends=Memory.v13eDefense?.allies
    if(power&&paths[n].length===2)i.fire=(${observe})(area.find(FIND_HOSTILE_CREEPS),Array.isArray(friends)?friends:[],ATTACK,RANGED_ATTACK)
    else delete i.fire`)
    inject(name,'  if(recall||!l||!g.reach||intercepted||l.avoid',`  const unsafeExit=l&&c.room.name===home&&(${blocked})(now,g.info,l.source.back,c.pos,m.role)
  if(unsafeExit)m.heldAt=now
  if(recall||!l||!g.reach||intercepted||unsafeExit||l.avoid`)
  }
  inject('commands',"      if(war.pause) order.action='evacuate'",`      if(c.memory.heldAt===Game.time){
        order.reason='gate-watch'
        order.action=c.store[RESOURCE_ENERGY]?'unload':'retreat'
      }
      else if(war.pause) order.action='evacuate'`)
  return m
}
module.exports={apply,blocked,observe}

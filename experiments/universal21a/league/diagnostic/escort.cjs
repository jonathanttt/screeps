'use strict'
const assert=require('node:assert/strict')
const arms=['Trio','Medic','Trio2','Medic2']
function apply(base,arm){
  assert(arms.includes(arm))
  if(arm.startsWith('Trio'))return base
  // Keep the same 1 ranged / 1 heal escort at capacities 600 and 650.
  // No changes to the 200-cost detached raiders or any economic policy.
  const rule='if (cap>=600 && contested) return {r:3,h:0}'
  assert.equal(base.desk.split(rule).length,2)
  const desk=base.desk.replace(rule,'')
  new Function('module','require',desk)
  return {...base,desk}
}
function monitor(){
  const born=new Set(),batch=new Map()
  let prev=new Map()
  return (t,all,logs,mem,seat,owner,C)=>{
    let ext=0
    const active=new Map(),home=all.find(c=>c.type==='spawn'&&owner(c)===seat).room
    for(const o of all){
      if(owner(o)!==seat)continue
      if(o.type==='extension'&&o.room===home)ext++
      if(o.type!=='creep')continue
      const id=String(o._id),m=mem[seat].creeps[o.name]
      if(o.spawning&&!born.has(id)){
        born.add(id)
        if(!t||m?.role!=='intercept'||!m.block)continue
        const count=k=>o.body.filter(b=>b.type===k).length
        batch.set(id,{t,room:m.target,price:o.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0),
          ranged:count(C.RANGED_ATTACK),heal:count(C.HEAL),cap:300+50*(prev.get('extensions')||0),
          onDuty:0,here:0,fire:0,hurt:0,last:t})
      }
      const row=batch.get(id)
      if(!row||o.spawning)continue
      active.set(id,row)
      row.last=t
      row.onDuty++
      if(o.room===row.room)row.here++
    }
    for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
      if(e.event!==C.EVENT_ATTACK)continue
      const shooter=prev.get(String(e.objectId)),victim=prev.get(String(e.data.targetId))
      if(shooter)shooter.fire+=e.data.damage||0
      if(victim)victim.hurt+=e.data.damage||0
    }
    active.set('extensions',ext)
    prev=active
    return [...batch.values()]
  }
}
module.exports={arms,apply,monitor}

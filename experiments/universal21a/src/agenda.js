'use strict'
// Permanent jobs survive RCL changes. Reconcile completed work against actual
// structures and living crews, not stale object IDs or previous spawn intents.
function reconcile(sp,crew,status,d){
 const room=sp.room,level=room.controller.level,v=Memory.v13e
 const list=v.agenda||(v.agenda={})
 const tasks={}
 const local=crew.filter(c=>!c.spawning&&!c.memory.remote&&c.room.name===room.name)
 const has=role=>local.some(c=>c.memory.role===role)
 function job(id,minimum,state,amount){
  const old=list[id]
  if(level<minimum&&!old)return
  if(level<minimum)state='locked'
  const item=list[id]={start:old?.start??Game.time,state,since:old?.state===state?old.since:Game.time}
  if(amount!=null)item.amount=amount
  tasks[id]=state
 }
 const paused=status.wartime.pause
 const structures=room.find(FIND_MY_STRUCTURES)
 const extensions=structures.filter(o=>o.structureType===STRUCTURE_EXTENSION).length
 const need=level>=3?8:5
 const stock=room.storage?.my&&room.storage.isActive()?room.storage.store[RESOURCE_ENERGY]||0:0
 job('supply',1,paused?'paused':has('m')&&has('c')?'active':'restart')
 job('controller',1,paused?'paused':d.peak>level?'regain':d.mode==='sprint'?'sprint':has('u')||has('w')?'active':'waiting',d.metrics.gap)
 job('scout',1,paused?'paused':d.metrics.scouts?'active':'waiting')
 job('extension',2,extensions>=need?'ready':paused?'paused':'building',extensions)
 job('remote',2,paused?'recall':d.remote)
 job('tower',3,status.defense.towers<Math.min(2,CONTROLLER_STRUCTURES[STRUCTURE_TOWER][level]||0)?paused?'paused':'building':status.defense.deficit?'refill':'ready',status.defense.towers)
 job('storage',4,!room.storage?'waiting':paused?'paused':stock>=d.buffer?'ready':'saving',stock)
 return tasks
}
module.exports={reconcile}

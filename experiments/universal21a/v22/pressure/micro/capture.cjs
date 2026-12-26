'use strict'
const {home,north}=require('../lab/world.cjs')
const terrain=require('../../../../universalc/fixture-84965224.json')
const rooms=[home,north]
const types=new Set(['spawn','extension','controller','source','storage','tower','road','constructedWall','constructionSite','container','rampart'])
// Positive unit indices and negative structure indices share one namespace.
// The dictionaries persist across frames. Distinct waves may reuse names.
function create(out,C,bot,other) {
  const unitIds=new Map(),structureIds=new Map(),orderIds=new Map()
  const units=[],structures=[],orders=[]
  Object.assign(out,{rooms,terrain:rooms.map(r=>terrain.rooms[r].terrain[0].terrain),units,structures,orders})
  const side=o=>o.user===bot.id?0:o.user===other.id?1:-1
  const id=key=>unitIds.get(key)??structureIds.get(key)??null
  function orderIndex(o,memory,tick){
    const entry=side(o)===0&&memory.unitOrders?.[o.name]
    if(!entry||typeof entry!=='object'||entry.tick!=null&&entry.tick!==tick)return -1
    const {tick:stamp,...fields}=entry
    const key=JSON.stringify(fields)
    if(!orderIds.has(key))orderIds.set(key,orders.push(fields)-1)
    return orderIds.get(key)
  }
  function unit(o,memory,tick) {
    const role=side(o)===0?memory.creeps?.[o.name]?.role:o.name
    if(!unitIds.has(o._id)){
      const uid=units.length
      unitIds.set(o._id,uid)
      units.push({id:uid,name:o.name,side:side(o),role:role||'?',body:o.body.map(p=>p.type),
        hitsMax:o.hitsMax,capacity:o.storeCapacity||0,first:tick,last:tick})
    }
    const uid=unitIds.get(o._id)
    units[uid].last=tick
    return uid
  }
  function capture(frame,objects,prev,logs,memory){
    const {tick}=frame,creeps=[],towers=[],actions=[],energy=[]
    for(const o of objects){
      const j=rooms.indexOf(o.room)
      if(j<0)continue
      if(o.type==='creep'){
        const uid=unit(o,memory,tick),old=prev.get(o._id)
        const ttl=o.spawning?null:Math.max(0,o.ageTime-tick)
        creeps.push([uid,j,o.x,o.y,o.hits,o.store?.energy||0,o.fatigue||0,ttl,!!o.spawning,orderIndex(o,memory,tick)])
        if(old&&!old.spawning&&(o.room!==old.room||o.x!==old.x||o.y!==old.y))actions.push([uid,'move',null,1])
      }else if(types.has(o.type)){
        if(!structureIds.has(o._id))structureIds.set(o._id,-structures.push([j,o.x,o.y,o.type,side(o),tick,tick]))
        structures[-1-id(o._id)][6]=tick
        if(o.type==='tower')towers.push([j,o.x,o.y,o.store?.energy||0,o.hits])
        if(o.type==='source')energy.push([j,o.x,o.y,o.energy||0,'source'])
      }else if(o.type==='energy')energy.push([j,o.x,o.y,o.energy||0,'drop'])
    }
    const typesByEvent={
      [C.EVENT_ATTACK]:'attack',[C.EVENT_HEAL]:'heal',[C.EVENT_HARVEST]:'harvest',
      [C.EVENT_UPGRADE_CONTROLLER]:'upgrade',[C.EVENT_TRANSFER]:'transfer',
      [C.EVENT_BUILD]:'build',[C.EVENT_REPAIR]:'repair',[C.EVENT_RESERVE_CONTROLLER]:'reserve',
      [C.EVENT_EXIT]:'exit',[C.EVENT_OBJECT_DESTROYED]:'destroy'
    }
    for(const [j,raw] of logs.entries())for(const e of Array.isArray(raw)?raw:JSON.parse(raw||'[]')){
      const d=e.data||{}
      let kind=typesByEvent[e.event],target=id(d.targetId)
      if(!kind)continue
      if(kind==='attack'&&d.attackType===C.EVENT_ATTACK_TYPE_DISMANTLE)kind='dismantle'
      if(kind==='reserve'||kind==='upgrade'){
        const pos=structures.findIndex(s=>s[0]===j&&s[3]==='controller')
        if(pos>=0)target=-1-pos
      }
      const source=id(e.objectId)
      if(source===null&&target===null)continue
      actions.push([source,kind,target,d.damage??d.amount??0])
    }
    towers.sort((a,b)=>a[1]-b[1]||a[2]-b[2])
    Object.assign(frame,{creeps,towers,actions,energy,blocked:!!memory.v13eStatus?.remote?.blocked?.includes(north),
      work:actions.some(a=>a[1]==='upgrade'),pause:!!memory.v13eStatus?.wartime?.pause})
    out.frames.push(frame)
  }
  return capture
}
module.exports={create}

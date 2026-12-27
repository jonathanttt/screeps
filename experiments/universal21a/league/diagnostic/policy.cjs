'use strict'
const assert=require('node:assert/strict')
const names=['Base','Feed','Limit','Rally','Both']
function instruments({feed,limit}){
  function trace(){
    if(Memory.dx?.tick!==Game.time)Memory.dx={tick:Game.time,spawn:[],rescue:0}
    return Memory.dx
  }
  function mason(c,target,sp,state){
    if(c.memory.role!=='b'||!target?.progressTotal||target.structureType!==STRUCTURE_EXTENSION)return false
    const r=sp.room,j=Memory.v21i?.j,need=Math.min(650,r.energyCapacityAvailable)
    const level=r.energyCapacityAvailable,available=r.energyAvailable,spawn=sp.store.energy
    const original=c.store.energy?'loaded':state.hold?'hold':available<need?'notFull':
      state.paid===Game.time?'served':!c.pos.isNearTo(sp)?'walk':spawn<25?'lowSpawn':'ready'
    // Only release a load for the first four Extensions. Keep emergency
    // staffing, replacement reservations and the original one-load limit.
    const enabled=feed&&level<500&&!state.hold&&!j?.floor&&!j?.due&&
      !['rebuild','emergency','recover'].includes(Memory.v13eStatus?.decision?.mode)
    const floor=Math.max(100,j?.reserve||0)
    const go=enabled&&(!c.pos.isNearTo(sp)||available>=floor+Math.min(spawn,c.store.getFreeCapacity(RESOURCE_ENERGY)))
    trace().builder={original,go,available,level,spawn,near:c.pos.isNearTo(sp),floor}
    return go
  }
  // No hindsight. Charge actual prior spawns on this route, plus the prospective
  // order. One opening allowance per 600 ticks, and 40% of recent receipts.
  function inspect(s,dest,tag,next,cost,cap,recent,premium,exposed){
    const now=Game.time,line=Memory.v13e?.outposts?.rooms?.[dest]
    const back=line?.back||0
    const history=Memory.dxCash ||= {}
    const past=history[dest] ||= []
    const receipts=back-(past[0]?.[1]??back)
    const paid=s.orders.filter(o=>o.tag==='escort'&&o.target===dest&&now-o.tick<600).reduce((a,o)=>a+o.cost,0)
    const allowance=600+Math.floor(.4*Math.max(0,receipts))
    const braking=!!(line?.brake>now),urgent=!!next?.urgent
    const reject=limit&&tag==='escort'&&(braking||paid+cost>allowance)
    const row={dest,tag,cost,cap,recent,premium,exposed:!!exposed,global:cap+(exposed?600:0)+premium,
      braking,urgent,paid,receipts,allowance,reject,until:!!(line?.until>now),danger:!!next?.danger}
    trace().bid=row
    return reject
  }
  function sample(){
    const book=Memory.dxCash ||= {}
    if(Game.time%20===0)for(const [name,r] of Object.entries(Memory.v13e?.outposts?.rooms||{})){
      const a=book[name] ||= []
      if(a[a.length-1]?.[0]!==Game.time)a.push([Game.time,r.back||0])
      while(a.length>1&&Game.time-a[1][0]>=600)a.shift()
    }
  }
  return {trace,mason,inspect,sample}
}
function apply(source,name){
  assert(names.includes(name))
  const m=['Rally','Both'].includes(name)?require('../evolve/wedge.cjs').apply(source,false):{...source}
  m.dx="module.exports=("+instruments.toString().replaceAll('\r\n','\n')+")("+JSON.stringify({feed:name==='Feed',limit:['Limit','Both'].includes(name)})+")"
  function patch(k,x,y){
    assert.equal(m[k].split(x).length,2,k+' '+x)
    m[k]=m[k].replace(x,()=>y)
  }
  for(const k of ['infra','he_infra']){
    patch(k,'function service(c, target, sp, state) {',`function service(c, target, sp, state) {
  const reserved=require('dx').mason(c,target,sp,state)`)
    patch(k,'sp.room.energyAvailable < Math.min(650,sp.room.energyCapacityAvailable) ||',
      '!reserved && sp.room.energyAvailable < Math.min(650,sp.room.energyCapacityAvailable) ||')
    patch(k,'(sp.room.energyAvailable >= Math.min(650,sp.room.energyCapacityAvailable) ||',
      '(reserved || sp.room.energyAvailable >= Math.min(650,sp.room.energyCapacityAvailable) ||')
  }
  patch('block',' siege.settle(sp,now)'," siege.settle(sp,now)\n require('dx').sample()")
  patch('block','if(recent+cost>cap+(exposed?600:0)+premium)return',`if(recent+cost>cap+(exposed?600:0)+premium)return
   if(require('dx').inspect(s,dest,tag,next,cost,cap,recent,premium,exposed))return`)
  patch('block','if(shot&&c.rangedAttack(shot)===OK){',`if(shot&&c.rangedAttack(shot)===OK){
      if(power(shot)&&near(shot))require('dx').trace().rescue++`)
  patch('block','if(sp.spawnCreep(body,name,{memory})!==OK)return',`if(sp.spawnCreep(body,name,{memory})!==OK)return
 require('dx').trace().spawn.push({...require('dx').trace().bid,name})`)
  return m
}
module.exports={names,apply,instruments}

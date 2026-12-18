'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const v10=require('../v10/plan.cjs')
const variants=['v13lean','v13','v13steady','v13range']
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8').replaceAll('\r\n','\n')
function change(s,a,b){
  assert.equal(s.split(a).length,2,'Check upstream: '+a)
  return s.replace(a,()=>b)
}
function prepare(seed,mode='open',variant='v13'){
  assert(variants.includes(variant))
  // Base on V10 'flow' (remote-truck flow only; prune hub handoff overhead and
  // V11's home-room miner/upgrader flow regression), add V11 dock anti-stall + V13 scaling.
  const game=v10.prepare(seed,mode,'flow')
  // Keep the two original variants byte-for-byte reproducible. Both new
  // variants can start direct charging as soon as RCL 3 is reached.
  for(const [side,bot] of game.modules.entries()){
    // steps[4] is the route to controller range. Use a half-room threshold
    // to start fleet upgrades one Extension earlier for longer supply lines.
    const longRoute=variant==='v13range'&&game.players[side].steps[4]>25
    const steady=variant==='v13steady'||(variant==='v13range'&&!longRoute)
    const corrected=steady||longRoute
    const chargeMin=corrected?300:variant==='v13lean'?650:550
    bot.dock=read('../v11/dock.js')
    bot.scale=read('scale.js')
    if(corrected){
      // An uncontested reservation can expire without ever becoming blocked.
      bot.scale=change(bot.scale,
`  if(intel&&intel.reservation===sp.owner.username)Memory.remoteReserved=true
  if(intel&&intel.blocked)Memory.remoteReserved=false
  return Boolean(Memory.remoteReserved&&intel&&!intel.blocked)`,
`  return Boolean(intel&&!intel.blocked&&intel.reservation===sp.owner.username&&intel.expires>Game.time)`)
    }

    let inf=bot.infra
    inf=change(inf,'const capacity=level>=3?7:level===2?5:0','const capacity=level>=3?8:level===2?5:0')
    inf=change(inf,'sp.pos.x-5);x<=Math.min(47,sp.pos.x+5)','sp.pos.x-6);x<=Math.min(47,sp.pos.x+6)')
    inf=change(inf,'sp.pos.y-5);y<=Math.min(47,sp.pos.y+5)','sp.pos.y-6);y<=Math.min(47,sp.pos.y+6)')
    inf=change(inf,'if(n>=Math.min(25,c.store.getCapacity(E))&&c.withdraw(sp,E,n)===OK)',
      'if((sp.room.energyAvailable>=sp.room.energyCapacityAvailable||sp.room.controller.level<3)&&n>=Math.min(25,c.store.getCapacity(E))&&c.withdraw(sp,E,n)===OK)')
    // Before switching to the new fleet, keep V12's construction supply active.
    if(corrected)inf=change(inf,'sp.room.controller.level<3',`sp.room.energyCapacityAvailable<${steady?700:650}||sp.room.controller.level<3`)
    bot.infra=inf

    let a=bot.adaptive
    a="const scale=require('scale')\n"+a
    a=change(a,'return {i,j,pos,bay,posts,gate,weight,fleet}','return {i,j,pos,bay,posts,gate,weight,delivery,fleet}')
    a=change(a,
`function request(crew,sp,mask,order) {`,
`function request(crew,sp,mask,order,intel) {
  if(scout.needed(crew)){
    const room=sp.room
    if(!sp.spawning&&room.energyAvailable>=50)sp.spawnCreep([MOVE],'s-'+P.rooms[0]+'-'+Game.time,{memory:{scout:true}})
    return Math.max(room.energyCapacityAvailable-room.energyAvailable,Memory.infra?.need||0)
  }
  const scaled=scale.planSpawn({crew,sp,mask,order,fields,P,intel})
  if(scaled){
    const room=sp.room
    if(!scaled.idle){
      const scCost=scale.costOf(scaled.body)
      if(!sp.spawning&&room.energyAvailable>=scCost&&sp.spawnCreep(scaled.body,scaled.name,{memory:scaled.memory})===OK&&scaled.scaled)
        Memory.scaledSpawns=(Memory.scaledSpawns||0)+1
    }
    return Math.max(room.energyCapacityAvailable-room.energyAvailable,Memory.infra?.need||0)
  }`)
    a=change(a,'let need=request(crew,sp,mask,order)','let need=request(crew,sp,mask,order,intel)')

    // Carry-weighted dynamic truck assignment across home and reserved remote lines.
    a=change(a,
`  const allocation=[0,0,0,0]
  for (const c of trucks) allocation[c.memory.field]++`,
`  const reservedNow=scale.reservedRemote(intel,sp)
  const allocation=[0,0,0,0]
  for (const c of trucks) allocation[c.memory.field]+=scale.parts(c,CARRY)`)
    a=change(a,
`      allocation[m.field]--
      const candidates=flows.filter(d=>d.team.length && open(d.f.i) && !!d.f.j===!!cross)
      const rank=d=>allocation[d.f.i]/d.f.fleet - d.stored/650 +
        (d.src && !d.src.energy && !d.stored ? .4:0) + (m.field===d.f.i?0:.08)
      if (candidates.length) m.field=candidates.sort(by(rank))[0].f.i
      allocation[m.field]++`,
`      const cParts=scale.parts(c,CARRY)
      allocation[m.field]-=cParts
      const candidates=flows.filter(d=>d.team.length && open(d.f.i) && !!d.f.j===!!cross)
      const rank=d=>allocation[d.f.i]/scale.targetCarry(d.f,reservedNow) - d.stored/650 +
        (d.src && !d.src.energy && !d.stored ? .4:0) + (m.field===d.f.i?0:.08)
      if (candidates.length) m.field=candidates.sort(by(rank))[0].f.i
      allocation[m.field]+=cParts`)

    // V11 dock loader selection + partial stall departure.
    a=change(a,'    const active=local[0]',`    const dockManager=require('dock')
    const active=dockManager.select(local,team,f.bay)
    const departing=active && dockManager.monitor(active)`)
    a=change(a,'      if (t!==active && t.room.name===names[f.j]) go(t,f.bay,2)',`      if(t===active && departing)continue
      if (t!==active && t.room.name===names[f.j]) go(t,f.bay,2)`)
    a=change(a,'let free=active ?','let free=active && !departing ?')
    a=change(a,'    if (active) {','    if (active && !departing) {')

    // Senior 5-WORK miners stand adjacent to bay and harvest continuously so
    // zero source regeneration is lost while heavy haulers are en route.
    a=change(a,
      'if (src.energy && space>=m.getActiveBodyparts(WORK)*HARVEST_POWER && m.pos.isNearTo(src)) m.harvest(src)',
      'if (src.energy && (space>=m.getActiveBodyparts(WORK)*HARVEST_POWER || m.getActiveBodyparts(WORK)>=4) && m.pos.isNearTo(src)) m.harvest(src)')

    // Direct extension + spawn charging by returning haulers.
    a=change(a,'  const received=new Set()','  const received=new Set(), usedExt=new Set()')
    a=change(a,
`    if (need && cargo) {
      const n=Math.min(need,cargo)
      need-=n
      if (!tr.pos.isNearTo(sp)) go(tr,base,1)
      else if (tr.transfer(sp,E,n)===OK && n===cargo) travel(tr,f.bay,f)
      continue
    }`,
`    if (need>0 && cargo) {
  if(sp.room.controller.level>=3&&sp.room.energyCapacityAvailable>=${chargeMin}){
        const res=scale.fillEnergy(tr,sp,go,base,usedExt)
        if(res){
          need=Math.max(0,need-Math.min(need,cargo))
          if(res==='empty')travel(tr,f.bay,f)
          continue
        }
      }else{
        const n=Math.min(need,cargo)
        need-=n
        if (!tr.pos.isNearTo(sp)) go(tr,base,1)
        else if (tr.transfer(sp,E,n)===OK && n===cargo) travel(tr,f.bay,f)
        continue
      }
    }`)

    // Upgrader capacity-aware transfer, pickup, and peer sharing for 5-7 WORK upgraders.
    a=change(a,'u.pos.inRangeTo(controller,3) && u.store[E]<=36','u.pos.inRangeTo(controller,3) && u.store.getFreeCapacity(E)>=14')
    a=change(a,'if (u.store[E]<26 && !received.has(u))','if (u.store[E]<Math.max(26,u.getActiveBodyparts(WORK)*6) && !received.has(u))')
    a=change(a,'if (u.store[E]>=18) {\n      const dry=workers.find(c=>c!==u && c.store[E]<=6','if (u.store[E]>=Math.max(18,u.getActiveBodyparts(WORK)*4)) {\n      const dry=workers.find(c=>c!==u && c.store[E]<=Math.max(6,c.getActiveBodyparts(WORK)*2)')
    if(corrected){
      // During the transition planSpawn delegates to the original roster.
      // Do not stop charging Extensions when only the Spawn is full.
      a=change(a,'  const refill=sp.store.getFreeCapacity(E)',
`  if(room.controller.level>=3)return Math.max(0,room.energyCapacityAvailable-room.energyAvailable,Memory.infra?.need||0)
  const refill=sp.store.getFreeCapacity(E)`)
      bot.delivery=read('delivery.js')
      a=change(a,'trucks.sort(by(t=>dist(t.pos,base)))',
        'trucks.sort(by(t=>dist(t.pos,base)-(t.memory.refill&&t.memory.refillEnd>Game.time?100:0)))')
    }
    if(steady){
      // Finish building capacity for a full-size remote miner before converting.
      bot.scale=change(bot.scale,'if(level<3||cap<650)return null','if(level<3||cap<700)return null')
      a=change(a,'scale.fillEnergy(tr,sp,go,base,usedExt)',"require('delivery').dispatch(tr,sp,go,usedExt,need)")
      a=change(a,'need=Math.max(0,need-Math.min(need,cargo))','need-=res.amount')
      a=change(a,"if(res==='empty')travel","if(res.empty)travel")
    }
    if(longRoute){
      a=change(a,'  let need=request(crew,sp,mask,order,intel)',`  let need=request(crew,sp,mask,order,intel)
  if(controller.level>=3){
    if(Memory.lastProgress!==controller.progress){
      Memory.lastProgress=controller.progress
      Memory.progressTick=Game.time
    }
    if(Game.time-Memory.progressTick>=ENERGY_REGEN_TIME)Memory.forceDelivery=true
  }`)
      a=change(a,'const res=scale.fillEnergy(tr,sp,go,base,usedExt)',`if(Memory.forceDelivery){
          const shipment=require('delivery').dispatch(tr,sp,go,usedExt,need)
          if(shipment){
            need-=shipment.amount
            if(shipment.empty)travel(tr,f.bay,f)
            continue
          }
        }
        const res=!Memory.forceDelivery&&scale.fillEnergy(tr,sp,go,base,usedExt)`)
    }
    bot.adaptive=a
  }
  return game
}
module.exports={variants,prepare}

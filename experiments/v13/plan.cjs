'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const v10=require('../v10/plan.cjs')
const variants=['v13lean','v13']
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
  const chargeMin=variant==='v13lean'?650:550
  for(const bot of game.modules){
    bot.dock=read('../v11/dock.js')
    bot.scale=read('scale.js')

    let inf=bot.infra
    inf=change(inf,'const capacity=level>=3?7:level===2?5:0','const capacity=level>=3?8:level===2?5:0')
    inf=change(inf,'sp.pos.x-5);x<=Math.min(47,sp.pos.x+5)','sp.pos.x-6);x<=Math.min(47,sp.pos.x+6)')
    inf=change(inf,'sp.pos.y-5);y<=Math.min(47,sp.pos.y+5)','sp.pos.y-6);y<=Math.min(47,sp.pos.y+6)')
    inf=change(inf,'if(n>=Math.min(25,c.store.getCapacity(E))&&c.withdraw(sp,E,n)===OK)',
      'if((sp.room.energyAvailable>=sp.room.energyCapacityAvailable||sp.room.controller.level<3)&&n>=Math.min(25,c.store.getCapacity(E))&&c.withdraw(sp,E,n)===OK)')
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
    bot.adaptive=a
  }
  return game
}
module.exports={variants,prepare}

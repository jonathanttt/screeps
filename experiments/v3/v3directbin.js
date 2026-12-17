// W2N2 express routes. Every miner can fill a passing carrier while harvesting.
// Three miners share one loading tile. Two waiting positions avoid blocking it.
'use strict'
const E=RESOURCE_ENERGY
const jobs=[
  ['miner',[WORK,WORK,CARRY,MOVE]],
  ['carrier',[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE]],
  ['upgrader',[WORK,WORK,CARRY,MOVE]]
]
const order=['m0','c0','m1','c1','m2','m3','c2','c3','m4','m5','u0','u1','u2','u3','u4','u5','u6','u7','u8','u9']
function go(c,p,r=0) {
  if(!c.fatigue && !c.pos.inRangeTo(p,r))c.moveTo(p,{range:r,reusePath:2,maxRooms:1,ignoreCreeps:false})
}
module.exports.loop = function(){
  const sp=Game.spawns.Spawn1, room=sp.room, ctrl=room.controller
  const crew=Object.values(Game.creeps)
  for(const name in Memory.creeps)if(!Game.creeps[name])delete Memory.creeps[name]
  const roster=new Map(crew.map(c=>[c.memory.job,c]))
  if(!sp.spawning){
    const job=order.find(k=>!roster.has(k))
    if(job){
      const [role,body]=jobs.find(([r])=>r[0]===job[0])
      const index=+job.slice(1),route=index%2,slot=Math.floor(index/2)
      sp.spawnCreep(body,role[0]+route+'-'+Game.time,{memory:{job,role,route,slot}})
    }
  }
  const sources=room.find(FIND_SOURCES).sort((a,b)=>a.pos.x-b.pos.x)
  const piles=room.find(FIND_DROPPED_RESOURCES).filter(o=>o.resourceType===E)
  let need=sp.store.getFreeCapacity(E)
  const pt=(x,y)=>new RoomPosition(x,y,room.name)
  for(const side of [0,1]){
    const living=crew.filter(c=>!c.spawning && c.memory.route===side)
    const miners=living.filter(c=>c.memory.role==='miner')
    const trucks=living.filter(c=>c.memory.role==='carrier')
    const workers=living.filter(c=>c.memory.role==='upgrader')
    const src=sources[side],d=side?-1:1
    const load=pt(src.pos.x+2*d,src.pos.y)
    const send=pt(side?27:23,31)
    const bin=room.find(FIND_STRUCTURES).find(o=>o.structureType===STRUCTURE_CONTAINER && o.pos.isEqualTo(send))
    const site=room.find(FIND_MY_CONSTRUCTION_SITES).find(o=>o.pos.isEqualTo(send))
    if(!bin && !site)room.createConstructionSite(send,STRUCTURE_CONTAINER)
    let supply=bin?bin.store[E]:0
    const stock=piles.find(p=>p.pos.isEqualTo(send))
    let available=stock?stock.amount:0
    const ore=piles.filter(p=>p.pos.isNearTo(src)).sort((a,b)=>b.amount-a.amount)
    for(const t of trucks){
      if(!t.store[E])t.memory.out=false
      if(t.store[E]>=140 || (!src.energy && t.store[E] && !ore.length && miners.every(m=>!m.store[E])))t.memory.out=true
    }
    const incoming=trucks.filter(t=>!t.memory.out).sort((a,b)=>a.pos.getRangeTo(load)-b.pos.getRangeTo(load)||a.name.localeCompare(b.name))
    const t=incoming[0]
    let free=t?t.store.getFreeCapacity(E):0
    if(t){
      const pile=ore.find(p=>t.pos.isNearTo(p))
      if(pile && free && t.pickup(pile)===OK)free-=Math.min(free,pile.amount)
      go(t,load)
    }
    for(const other of incoming.slice(1))go(other,pt(load.x+d,load.y+1))
    for(const m of miners){
      go(m,pt(src.pos.x+d,src.pos.y+[0,1,-1][m.memory.slot]))
      let roomLeft=m.store.getFreeCapacity(E)
      if(free && m.store[E] && m.pos.isNearTo(t)){
        const n=Math.min(free,m.store[E])
        if(m.transfer(t,E,n)===OK){free-=n;roomLeft+=n}
      }
      // Don't idle through the first regeneration cycle before the first hauler exists.
      if((roomLeft>=4||Game.time<410)&&src.energy&&m.pos.isNearTo(src))m.harvest(src)
    }
    for(const tr of trucks.filter(c=>c.memory.out)){
      if(need){
        const n=Math.min(need,tr.store[E])
        if(tr.pos.isNearTo(sp)){
          if(tr.transfer(sp,E,n)===OK)need-=n
          if(n===tr.store[E])go(tr,load,1)
        }else go(tr,sp.pos,1)
      }else if(tr.pos.isEqualTo(send)){
        if(bin)tr.transfer(bin,E)
        else tr.drop(E)
        go(tr,load,1)
      }else go(tr,send)
    }
    for(const u of workers){
      const [dx,dy]=[[-1,0],[1,0],[0,1],[-1,1],[1,1]][u.memory.slot]
      go(u,pt(send.x+dx,send.y+dy))
      if(available && u.pos.isNearTo(stock) && u.store[E]<=10 && u.pickup(stock)===OK)
        available-=Math.min(available,u.store.getFreeCapacity(E))
      else if(supply && u.pos.isNearTo(bin) && u.store[E]<=10){
        const n=Math.min(supply,u.store.getFreeCapacity(E))
        if(u.withdraw(bin,E,n)===OK)supply-=n
      }
      if(u.store[E]){
        if(site)u.build(site)
        else u.upgradeController(ctrl)
      }
    }
  }
}

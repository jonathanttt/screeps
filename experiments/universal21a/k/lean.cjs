'use strict'
const assert=require('node:assert/strict'),base=require('./challenger.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')

// Called by local, remote, and expedition requesters. Only the largest
// single job must fit. Clear unused reservations on the next game tick.
function bank(){
  function begin(){
    const book=Memory.v21i
    if(book.cash?.tick!==Game.time)book.cash={tick:Game.time,bid:0,goal:0}
    return book.cash
  }
  function bid(price){
    const s=begin()
    s.bid=Math.max(s.bid,price)
  }
  function body(parts){bid(parts.reduce((n,p)=>n+BODYPART_COST[p],0))}
  function target(sp){
    const s=begin(),room=sp.room,balance=room.energyAvailable
    const j=Memory.v21i.j
    const safety=Memory.v13eStatus?.decision?.mode
    const crisis=['emergency','rebuild','recover'].includes(safety)
    const cap=room.energyCapacityAvailable
    // Keep launch liquidity during bootstrap. Later, avoid locking all
    // extensions full between bids. A builder still needs energy in Spawn.
    const bootstrap=Game.time-Memory.v13e.since<450||room.controller.level===1
    const requested=Math.max(s.bid,j?.due==='m'&&s.bid?0:(j?.reserve||0))
    const stock=balance<100?210:0
    const infrastructure=Memory.v13e.infra?.need||0
    const goal=crisis||bootstrap?cap:Math.max(requested,stock)
    s.goal=Math.min(cap,Math.max(goal,balance+infrastructure))
    return Math.max(0,s.goal-balance)
  }
  function allowUnload(sp){
    // Remote deliveries run before home job selection. Check the previous
    // tick's unmet order too, and spill to local workers between bids.
    return target(sp)>0||sp.room.energyAvailable<(Memory.v13e.leanBid||0)
  }
  function request(sp,price){
    bid(price)
    const need=target(sp)
    Memory.v13e.leanBid=need?begin().goal:0
    return need
  }
  return {bid,body,target,request,allowUnload}
}

function miner(team,cap){
  // Future survivors own the first claim to each field's five WORK.
  // Pay for a permanent 5-WORK post only when this cohort is retiring.
  const survivors=team.filter(c=>c.spawning||c.ticksToLive>240)
  const committed=survivors.reduce((n,c)=>n+c.getActiveBodyparts(WORK),0)
  const w=Math.max(1,Math.min(5-committed,Math.floor((cap-100)/100)))
  const moves=w>=3&&cap>=w*100+150?2:1
  return [...Array(w).fill(WORK),CARRY,...Array(moves).fill(MOVE)]
}
function match(seed,i,v){
  assert.equal(v,'Lean')
  const r=base.match(seed,i,'Kplus'),k=r.candidate,m=r.modules[k]
  function patch(key,from,to){
    assert.equal(m[key].split(from).length,2,key+' hook '+from)
    m[key]=m[key].replace(from,()=>to)
  }
  m.leanBank="'use strict'\nmodule.exports=("+bank.toString()+")()\nmodule.exports.miner="+miner.toString()
  patch('iCampaign',' if(sp.room.energyAvailable<(paired?400:cost))',
    " require('leanBank').bid(cost)\n if(sp.room.energyAvailable<(paired?400:cost))")
  patch('jControl',"const body=role==='m'?[WORK,WORK,WORK,WORK,WORK,CARRY,MOVE,MOVE]:",
    "const body=role==='m'?require('leanBank').miner(team,sp.room.energyCapacityAvailable):")
  for(const p of ['','he_']){
    const a=p+'u18adaptive',u=p+'u18remote',s=p+'u16scale',infra=p+'infra'
    patch(u,"  const memory = { role, line:order[2],",
      "  require('leanBank').body(body)\n  const memory = { role, line:order[2],")
    patch(u,"  const list=[sp,...sp.room.find(FIND_MY_STRUCTURES).filter(t=>t.structureType===STRUCTURE_EXTENSION),",
      "  const pool=require('leanBank').allowUnload(sp)||!locals.some(w=>w.memory.role==='u')\n"+
      "  const list=[...(pool?[sp,...sp.room.find(FIND_MY_STRUCTURES).filter(t=>t.structureType===STRUCTURE_EXTENSION)]:[]),")
    patch(a,'if (Memory.v13e.lastSpawn===Game.time) return sp.room.energyCapacityAvailable-sp.room.energyAvailable',
      "if (Memory.v13e.lastSpawn===Game.time) return require('leanBank').request(sp,0)")
    patch(a,'return Math.max(room.energyCapacityAvailable - room.energyAvailable, Memory.v13e.infra?.need || 0)',
      "return require('leanBank').request(sp,scaled.idle?0:scale.costOf(scaled.body))")
    patch(a,'if (room.controller.level >= 1)\n      return Math.max(\n        0,\n        room.energyCapacityAvailable - room.energyAvailable,\n        Memory.v13e.infra?.need || 0,\n      )',
      "if (room.controller.level >= 1) return require('leanBank').request(sp,cost)")
    patch(s,"const w=cap>=650?5:alone&&cap>=550?4:3\n    return job('m',f.i,free(team),body(w,cap>=w*100+150?2:1,cap>=w*100+200?2:1))",
      "return job('m',f.i,free(team),require('leanBank').miner(team,cap))")
    // Shrink partial replenishments. A lean truck still carries at least
    // two pairs, and an empty field can order a full body.
    patch(s,"Math.max(3,l.goal-l.carry)","Math.max(2,l.goal-l.carry)")
    patch(s,"const target=Math.max(14,Math.min(22,Math.ceil((policy.metrics?.home||18)+(policy.metrics?.inbound||0)-4)))",
      "const target=Math.max(14,Math.min(22,Math.ceil((policy.metrics?.home||18)+(policy.metrics?.inbound||0)-6)))")
    patch(s,"const w=Math.min(cap>=650?5:cap>=550?4:3,Math.max(2,target-work))",
      "const w=Math.min(cap>=650?5:cap>=550?4:3,Math.max(2,target-work))\n    if(work>=14&&target-work<2)return")
    // Flat-ground roads do not improve a loaded 1:1 vehicle's speed.
    patch(infra,"if (p && room.createConstructionSite(p, STRUCTURE_ROAD) === OK)",
      "if (p && room.getTerrain().get(p.x,p.y)===TERRAIN_MASK_SWAMP && room.createConstructionSite(p, STRUCTURE_ROAD) === OK)")
  }
  r.players[k].hash=hash(m)
  r.remoteHash=hash(base.locked.flatMap(key=>[m[key],m['he_'+key]]))
  return r
}
module.exports={...base,match,bank,miner}

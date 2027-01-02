'use strict'
const assert=require('node:assert/strict')
// Snapshot the one squad ledger at t0. The other army remains under block.
// Read only from the candidate. Other players are scored from engine events.
function observe(){
  let initial,previous,shots=0,hits=0,onCivilian=0,born=0
  const known=new Set(),orders={},mismatches=[]
  let previousGap=0
  return (t,mem,seat,all,logs,owner,C)=>{
    const m=mem[seat],a=m.press
    const counts={paid:a.spent,shots:a.shots,workers:a.miners,trucks:a.loaded,reassigned:a.released}
    if(!t)initial=counts
    const now=new Map()
    for(const c of all){
      if(c.type!=='creep')continue
      const ours=owner(c)===seat
      const role=ours&&m.creeps[c.name]
      const press=!!role?.press
      if(press)known.add(c._id)
      if(t&&c.spawning&&press&&!previous.has(c._id)){
        const order=orders[role.target]||={count:0,first:t,cost:0}
        order.count++
        order.cost+=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
        born++
      }
      now.set(c._id,{press,armed:!ours&&c.body.some(b=>[C.ATTACK,C.RANGED_ATTACK].includes(b.type))})
    }
    if(t)for(const raw of logs){
      if(!raw||raw==='[]')continue
      for(const e of JSON.parse(raw)){
        if(e.event!==C.EVENT_ATTACK||!previous.get(e.objectId)?.press)continue
        shots++
        hits+=e.data.damage||0
        if(previous.get(e.data.targetId)?.armed===false)onCivilian+=e.data.damage||0
      }
    }
    previous=now
    const delta=Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v-initial[k]]))
    const paid=Object.values(orders).reduce((n,x)=>n+x.cost,0)
    const gap=delta.paid-paid
    if(gap!==previousGap){
      const actual=all.filter(c=>c.type==='creep'&&owner(c)===seat&&c.spawning)
        .map(c=>({name:c.name,role:m.creeps[c.name]?.role,cost:c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)}))
      mismatches.push({t,gap,actual,lastIntent:a.last})
      previousGap=gap
    }
    assert.equal(paid,born*200)
    return {...delta,paid,...(mismatches.length?{intentCost:delta.paid,mismatches}:{}),born,actors:known.size,orders,attackEvents:shots,hits,onCivilian}
  }
}
module.exports={observe}

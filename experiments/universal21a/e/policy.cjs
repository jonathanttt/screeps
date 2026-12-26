'use strict'
const assert=require('node:assert/strict')

// Home-only replacement for the rigid starter roster once the first
// extensions come online. Outpost workers never enter this queue.
function homeBudget({crew,sp,order,fields,P,seatCount}){
  const room=sp.room,cap=room.energyCapacityAvailable
  const policy=Memory.v13eStatus?.decision
  if(cap<400||room.controller.level>3||!['economy','expand'].includes(policy?.mode))return
  const parts=(c,p)=>c.body.filter(b=>b.type===p&&b.hits!==0).length
  const body=(w,c,m)=>[...Array(w).fill(WORK),...Array(c).fill(CARRY),...Array(m).fill(MOVE)]
  const live=(role,lead,i)=>crew.filter(c=>c.memory.role===role&&
    (i===undefined||c.memory.field===i)&&(c.spawning||c.ticksToLive>lead))
  const count=(team,p)=>team.reduce((n,c)=>n+parts(c,p),0)
  const status=Memory.v13eStatus.homeBudget={capacity:cap}
  function job(role,field,slot,body){
    const key=role+field+'-'+slot
    status.next=role
    status.cost=body.reduce((n,p)=>n+BODYPART_COST[p],0)
    return {memory:{role,field,slot,key},body,name:key+'-'+Game.time,scaled:true}
  }
  function free(team){
    let k=0
    while(team.some(c=>c.memory.slot===k))k++
    return k
  }
  const miners=live('m',0),cars=live('c',0)
  if(!miners.length)return job('m',0,0,body(2,1,1))
  if(!cars.length)return job('c',0,0,body(0,2,2))

  // Prefer two buffered miners over three large miners on a 10/tick source.
  const lines=fields.map(f=>{
    const team=live('m',35+Math.ceil(2*f.weight),f.i)
    const work=count(team,WORK)
    const truck=live('c',32+f.weight,f.i)
    const carry=count(truck,CARRY)
    const goal=Math.max(6,Math.min(30,Math.ceil((f.delivery*2+10)/5)))
    return {f,team,work,truck,carry,goal}
  })
  const mining=lines.filter(l=>l.work<6&&l.team.length<Math.min(l.f.posts.length,cap<450?3:2))
    .sort((a,b)=>a.work-b.work)[0]
  const workers=live('u',36+Math.ceil(P.costs[4]*2))
  const work=count(workers,WORK)
  const target=Math.min(25,policy.workCap||fields.length*10)
  Object.assign(status,{work,target,carry:lines.reduce((n,l)=>n+l.carry,0),goal:lines.reduce((n,l)=>n+l.goal,0)})
  if(mining){
    const {f,team}=mining
    const alone=f.posts.length===1
    const w=alone&&cap>=650?5:cap>=550?4:3
    return job('m',f.i,free(team),body(w,cap>=w*100+150?2:1,cap>=w*100+200?2:1))
  }
  const deficit=status.carry<status.goal&&lines.filter(l=>l.carry<l.goal).sort((a,b)=>a.carry/a.goal-b.carry/b.goal)[0]
  function addCar(l){
    // Fund only the missing capacity, with a minimum useful load of 150.
    const pairs=Math.min(5,Math.floor(cap/100),Math.max(3,l.goal-l.carry))
    return job('c',l.f.i,free(l.truck),body(0,pairs,pairs))
  }
  if(deficit&&deficit.carry<deficit.goal*.6)return addCar(deficit)
  if(order?.tower)return order
  function upgrade(){
    const slot=free(workers)
    if(slot>=seatCount||work>=target)return
    const w=Math.min(cap>=650?5:cap>=550?4:3,Math.max(2,target-work))
    return job('u',slot%fields.length,slot,body(w,cap>=100*w+150?2:1,cap>=100*w+200?2:1))
  }
  const u=upgrade()
  if(u&&work<12)return u
  if(order&&order.memory.role==='b')return order
  if(deficit)return addCar(deficit)
  return u||order||{idle:true}
}

function install(modules){
  const src=modules.u16scale
  const hook='  // Keep V13range'
  assert.equal(src.split(hook).length,2)
  modules.u16scale=src.replace(hook,'  const early=homeBudget({crew,sp,order,fields,P,seatCount})\n  if(early)return early\n'+hook)+'\n'+homeBudget.toString()+'\n'
  const spill=' || m.getActiveBodyparts(WORK) >= 4'
  assert.equal(modules.u18adaptive.split(spill).length,2)
  modules.u18adaptive=modules.u18adaptive.replace(spill,'')
  return modules
}
module.exports={install,homeBudget}

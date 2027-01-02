'use strict'
// A pre-surveyed candidate still has to prove a working delivery lane.
// Let the parent economy finish its own spawn and safety decisions first.
function need(plan,owned,team){
  if(!owned)return team.some(c=>c.memory.settler==='claim')?null:{settler:'claim',body:[CLAIM,MOVE]}
  const pioneer=team.filter(c=>c.memory.settler==='pioneer'&&(c.spawning||c.ticksToLive>85))
  if(pioneer.length>=4)return null
  const used=pioneer.map(c=>c.memory.slot)
  const slot=[0,1,2,3].find(n=>!used.includes(n))
  const pioneerJob=plan.mode==='pair'?(slot<2?'drill':'build'):undefined
  const [w,c,m]=pioneerJob==='drill'?[5,1,3]:pioneerJob==='build'?[1,6,6]:[2,4,6]
  const body=[...Array(w).fill(WORK),...Array(c).fill(CARRY),...Array(m).fill(MOVE)]
  return {settler:'pioneer',slot,pioneerJob,body}
}
function run(plan){
  if(plan.mode==='remote')return
  const v=Memory.v13e,status=Memory.v13eStatus
  const x=Memory.invest||={paid:0,tries:0,started:null}
  // An OK spawn intent can fail during settlement after a competing withdrawal.
  if(x.pending){
    const a=x.pending
    if(Game.creeps[a.name]){
      x.paid+=a.bill
      x.started??=a.tick
      if(a.claim)x.tries++
    }else x.missed=(x.missed||0)+1
    delete x.pending
  }
  const t=Game.rooms[plan.room],p=Game.rooms[plan.home],ctrl=t?.controller
  const team=Object.values(Game.creeps).filter(c=>c.memory.colony===plan.room&&c.memory.settler)
  if(team.length)require('bootstrap').run(plan)
  const s=v.outposts?.rooms[plan.room]
  if(!status?.ok||status.tick!==Game.time||status.paused||status.wartime?.blockRemote||status.wartime?.pause||
    status.defense?.threats||x.paid>=10000)return
  if(!ctrl||ctrl.owner&&!ctrl.my||ctrl.reservation&&ctrl.reservation.username!==p.controller.owner.username||
     t.find(FIND_HOSTILE_CREEPS).length||t.find(FIND_HOSTILE_STRUCTURES).length)return
  if(ctrl.my&&t.find(FIND_MY_SPAWNS).length)return
  if(!ctrl.my&&(!s||s.blocked||!s.pilotPaid||!(s.delivered>=s.pilotPaid)||x.tries>=2||
    Object.values(Game.rooms).filter(r=>r.controller?.my).length>=Game.gcl.level))return
  x.proved??=Game.time
  const spawn=p.find(FIND_MY_SPAWNS)[0]
  if(!spawn||spawn.spawning||v.lastSpawn===Game.time||p.storage?.store.energy<1800||!p.storage)return
  const req=need(plan,ctrl.my,team)
  if(!req)return
  const {body,...memory}=req
  const bill=body.reduce((sum,k)=>sum+BODYPART_COST[k],0)
  if(bill>p.energyAvailable||x.paid+bill>10000)return
  memory.colony=plan.room
  const name='open-'+Game.time
  const result=spawn.spawnCreep(body,name,{memory})
  if(result===OK){
    x.pending={name,bill,tick:Game.time,claim:req.settler==='claim'}
  }else x.error=result
}
module.exports={need,run}

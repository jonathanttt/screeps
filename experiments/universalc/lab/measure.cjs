'use strict'
const assert=require('node:assert/strict')
module.exports=function(result,initial,id,C,home){
  const own=o=>o.type==='creep'&&o.user===id
  const pool=os=>os.filter(o=>o.user===id&&['spawn','extension'].includes(o.type)).reduce((a,o)=>a+(o.store?.energy||0),0)
  const cost=body=>body.reduce((a,p)=>a+C.BODYPART_COST[p.type||p],0)
  const ctrl=os=>os.find(o=>o.type==='controller'&&o.room===home)
  const starting=initial.filter(own)
  const civilian=starting.filter(o=>o.room===home&&/^v13e-[mcudb]/.test(o.name))
  const names=new Set(starting.map(o=>o.name))
  const nonRemote=new Set(civilian.map(o=>o.name))
  const prior=ctrl(initial).progress
  const s=result.summary={initialPool:pool(initial),initialCrew:starting.length,initialCivilian:nonRemote.size,
    losses:0,cost:0,homeLosses:0,natural:0,exposedSpawns:0,exposedSpend:0,exposedLost:0,exposedLostCost:0,
    dangerMinPool:pool(initial),totalSpawn:0,shots:0,harvest:0,progress:0,maxEmpty:0,evacuated:0,back:0,paused:0,
    safe:null,secure:null,clear:null,harvestAfter:null,deliveryAfter:null,upgradeAfter:null}
  assert.equal(pool(initial),result.stage==='restart'?300:700)
  assert.equal(starting.length,result.stage==='restart'?0:result.stage==='partial'?19:18)
  result.frames=[];result.spawn=[];result.dead=[]
  const seen=new Set(),exposed=new Set(),out=new Set(),back=new Set()
  let prev=prior,empty=0,last
  return function observe(t,status,all,events){
    const mine=all.filter(own)
    const room=all.filter(o=>o.room===home)
    const controller=ctrl(room)
    const enemies=room.filter(o=>o.type==='creep'&&o.user==='2')
    const attacker=enemies.find(o=>o.body.some(p=>['attack','ranged_attack'].includes(p.type)&&p.hits>0))
    const towers=room.filter(o=>o.type==='tower')
    const spawn=room.find(o=>o.type==='spawn')
    assert(spawn&&controller)
    const bank=pool(room)
    const site=room.find(o=>o.type==='constructionSite'&&o.structureType==='tower')
    const secure=!attacker||controller.safeMode>t
    const prod=mine.filter(o=>!o.spawning&&o.room===home)
    const war=status.wartime
    if(controller.safeMode>t)s.safe??=t
    if(secure){s.secure??=t;s.poolAtSecure??=bank}
    if(!enemies.length)s.clear??=t
    if(war?.pause)s.paused++
    if(!s.secure||s.secure===t)s.dangerMinPool=Math.min(s.dangerMinPool,bank)
    const danger=!!status.defense.threats&&!status.defense.safeMode
    for(const o of mine){
      if(nonRemote.has(o.name)){
        if(o.room!==home)out.add(o.name)
        else if(out.has(o.name))back.add(o.name)
      }
      if(names.has(o.name))continue
      names.add(o.name)
      const amount=cost(o.body)
      result.spawn.push({t,name:o.name,cost:amount,danger})
      s.totalSpawn+=amount
      if(danger){
        exposed.add(o.name)
        s.exposedSpawns++
        s.exposedSpend+=amount
      }
    }
    s.evacuated=out.size;s.back=back.size
    for(const o of all){
      if(o.type!=='tombstone'||o.user!==id||seen.has(o.creepId))continue
      seen.add(o.creepId)
      if(o.creepTicksToLive<=1){s.natural++;continue}
      const amount=cost(o.creepBody)
      result.dead.push({t,name:o.creepName,room:o.room,cost:amount,ttl:o.creepTicksToLive})
      s.losses++;s.cost+=amount
      if(o.room===home)s.homeLosses++
      if(exposed.has(o.creepName)){s.exposedLost++;s.exposedLostCost+=amount}
    }
    s.maxEmpty=Math.max(s.maxEmpty,empty=prod.length?0:empty+1)
    const after=s.secure!=null&&t>s.secure
    for(const event of events){
      if(event.event===C.EVENT_HARVEST){
        s.harvest+=event.data.amount
        if(after)s.harvestAfter??=t-s.secure
      }
      if(event.event===C.EVENT_ATTACK&&towers.some(t=>t._id===event.objectId))s.shots++
      if(after&&event.event===C.EVENT_TRANSFER&&room.some(x=>x._id===event.data.targetId&&['spawn','extension'].includes(x.type)))s.deliveryAfter??=t-s.secure
    }
    if(after&&controller.progress>prev)s.upgradeAfter??=t-s.secure
    s.progress=controller.progress-prior
    prev=controller.progress
    s.finalPool=bank
    s.finalCrew=mine.length
    s.finalTowers=towers.length
    s.site=site?.progress??null
    s.towerEnergy=towers.map(o=>o.store?.energy||0)
    const frame={t,bank,crew:mine.length,home:prod.length,dead:s.losses,harvest:s.harvest,progress:s.progress,enemies:enemies.length,phase:war?.phase,
      outside:war?.evacuated,site:s.site,towers:s.towerEnergy,attacker:attacker?[attacker.x,attacker.y,attacker.hits]:null}
    if(t===1||t===result.limit||t%25===0||last.phase!==frame.phase||last.dead!==s.losses||t===s.secure||t===s.clear)result.frames.push(frame)
    last=frame
  }
}

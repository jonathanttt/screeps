'use strict'
const assert=require('node:assert/strict'),hash=body=>require('node:crypto').createHash('sha256').update(JSON.stringify(body)).digest('hex')
module.exports=(r,initial,user,C)=>{
 const own=o=>o.type==='creep'&&o.user===user,bank=o=>o?.store?.energy||0
 const cn=o=>o.room===r.home&&o.type==='controller'
 r.initial=hash(initial.filter(o=>r.rooms.includes(o.room)).map(o=>[o.type,o.room,o.x,o.y,o.user===user,o.name,o.body?.map(p=>p.type),o.hits,bank(o),o.progress,o.level,o.ageTime,o.downgradeTime,o.safeMode,o.safeModeAvailable]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))
 let prev=new Map(initial.filter(own).map(c=>[c._id,c]))
 const s=r.summary={upgrades:0,harvest:0,awayHarvest:0,spent:0,spawned:0,shots:0,lost:0,expired:0,build:0,remoteSpawn:0,remoteTransfer:0,damage:0,deposit:0,withdraw:0,refill:0}
 const known=new Set(prev.keys()),modes=r.modes={},timeline=r.timeline=[],frames=r.frames=[]
 let last='',ctrl=initial.find(cn).level
 return (t,state,all,logs)=>{
  const d=state.decision,war=state.wartime
  if(r.variant==='A'){
   assert(d&&d.mode&&d.reason&&d.peak>=state.rcl,'missing decision T'+t)
   assert(['open','hold','recall'].includes(d.remote))
  }
  const mode=d?.mode||war.phase
  modes[mode]=(modes[mode]||0)+1
  const room=all.filter(o=>o.room===r.home),mine=all.filter(own),idx=new Map(all.map(o=>[o._id,o]))
  const controller=room.find(cn),vault=room.find(o=>o.type==='storage')
  assert(controller?.level>0&&room.some(o=>o.type==='spawn'))
  const towers=room.filter(o=>o.type==='tower')
  const active=mine.filter(o=>!o.spawning)
  const events=[]
  s.pool=room.filter(o=>o.type==='spawn'||o.type==='extension').reduce((k,o)=>k+bank(o),0)
  s.vault=bank(vault);s.rcl=controller.level;s.alive=active.length
  s.away=active.filter(o=>o.room!==r.home).length
  s.loaded=towers.reduce((k,o)=>k+bank(o),0);s.towers=towers.length
  if(controller.level!==ctrl){events.push('rcl'+controller.level);ctrl=controller.level}
  if(controller.safeMode>t&&!s.safe){s.safe=t;events.push('safe')}
  for(const c of mine){
   if(!known.has(c._id)){
    known.add(c._id)
    const role=c.name.split('-')[1]
    s.spawned++;s.spent+=c.body.reduce((k,p)=>k+C.BODYPART_COST[p.type],0)
    if(/^r[vmc]/.test(role))s.remoteSpawn++
    events.push('spawn '+role)
   }
  }
  for(const [key,c] of prev)if(!idx.has(key)){
   if(c.ageTime<=t+1)s.expired++
   else{s.lost++;events.push('lost')}
  }
  for(const [i,log] of logs.entries())for(const e of log){
    if(towers.some(o=>o._id===e.objectId)&&e.event===C.EVENT_ATTACK)s.shots++
    if(e.event===C.EVENT_ATTACK&&known.has(e.data.targetId))s.damage+=e.data.damage||0
    if(!known.has(e.objectId))continue
    if(e.event===C.EVENT_HARVEST){s[i?'awayHarvest':'harvest']+=e.data.amount;if(!i)s.firstHarvest??=t}
    if(e.event===C.EVENT_UPGRADE_CONTROLLER){s.upgrades+=e.data.amount;s.firstUpgrade??=t}
    if(e.event===C.EVENT_BUILD)s.build+=e.data.amount
    if(e.event===C.EVENT_TRANSFER&&e.data.resourceType==='energy'){
     const target=idx.get(e.data.targetId)
     if(target?.type==='storage')s.deposit+=e.data.amount
     if(target?.type==='tower')s.refill+=e.data.amount
     const c=idx.get(e.objectId)||prev.get(e.objectId)
     if(!i&&c?.name.includes('-rc-'))s.remoteTransfer+=e.data.amount
    }
  }
  for(const e of logs[0])if(vault&&e.event===C.EVENT_TRANSFER&&e.objectId===vault._id)s.withdraw+=e.data.amount
  const key=[mode,d?.reason,d?.remote,war.phase,state.rcl].join('/')
  if(last!==key)timeline.push({t,mode,reason:d?.reason||war.phase,remote:d?.remote||null,war:war.phase,rcl:state.rcl})
  if(last!==key||t%10===0||t===r.limit||events.length||t===121||t===301||(t>=119&&t<=305&&require('./cases.cjs')[r.id].patrol)){
    frames.push({t,intercept:state.intercept,decision:d,war:war.phase,phase:state.remote?.phase,target:state.remote?.target,
     econ:state.economy,orders:state.tasks,events,s:{...s},safe:Math.max(0,(controller.safeMode||0)-t),
     units:all.filter(o=>o.type==='creep'&&!o.spawning).map(c=>[r.rooms.indexOf(c.room),c.x,c.y,c.user===user?c.name.split('-')[1]:c.user==='2'?'enemy':'visitor',bank(c),c.hits]),
     structures:room.filter(o=>['spawn','road','tower','extension','storage','constructionSite'].includes(o.type)).map(o=>[o.x,o.y,o.structureType||o.type,o.structureType?o.progress:bank(o),o.progressTotal||0]),
     sources:all.filter(o=>o.type==='source').map(o=>[r.rooms.indexOf(o.room),o.x,o.y,o.energy])})
  }
  last=key;prev=new Map(mine.map(c=>[c._id,c]))
 }
}

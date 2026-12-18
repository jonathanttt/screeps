'use strict'
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('./budget.js'),'utf8').replaceAll('\r\n','\n')
function patch(s,anchor,replacement){
  if(s.split(anchor).length!==2)throw Error('V15 budget hook changed: '+anchor)
  return s.replace(anchor,()=>replacement)
}
function install(bot,p) {
  bot.budget=source
  let a=bot.adaptive,s=bot.scale,i=bot.infra
  a=patch(a,'  const order=infra.run({sp,crew,P,home,remote,intel})',`  const vault=require('budget')
  const spending=vault.plan(sp,crew,scale.reservedRemote(intel,sp))
  const order=infra.run({sp,crew,P,home,remote,intel})`)
  a=patch(a,'  const received=new Set(), usedExt=new Set()',`  const received=new Set(), usedExt=new Set()
  if(spending)need=vault.supply(sp,go,usedExt,need)`)
  a=patch(a,'    if(forecast.enabled) {',`    if(spending && cargo && need<=0){
      const overflow=!workers.length||assigned.reduce((n,v)=>n+v,0)>(spending.throttle?700:1600)
      const depositing=vault.save(tr,sp,go,forecast,overflow)
      if(depositing){
        if(depositing==='empty')travel(tr,f.bay,f)
        continue
      }
    }
    if(forecast.enabled) {`)
  a=patch(a,'      m.out=false; delete m.dock','      m.out=false; delete m.save15; delete m.dock')
  a=patch(a,'  for (const u of workers) {',`  let workLeft=spending?.throttle?spending.work:Infinity
  for (const u of workers) {`)
  a=patch(a,'    if (u.store[E] && u.pos.inRangeTo(controller,3)) u.upgradeController(controller)',`    if (workLeft>0 && u.store[E] && u.pos.inRangeTo(controller,3) && u.upgradeController(controller)===OK)
      workLeft-=Math.min(u.store[E],u.getActiveBodyparts(WORK))`)
  s=patch(s,'  const maxWork=reserved?45:30','  const maxWork=Memory.budget15?.work||(reserved?45:30)')
  s=patch(s,'  if(fieldDeficit.length){',`  // Keep a controller worker alive even if external routes never fill.
  const lastSeat=Memory.budget15&&homeTrucks>=2&&!crew.some(c=>
    (c.memory.role==='u'||c.memory.role==='w')&&(c.spawning||c.ticksToLive>75))
  if(fieldDeficit.length&&!lastSeat){`)
  // Reuse the infrastructure planner's connectivity and reserved-route
  // checks for one real Storage on an open tile near the Spawn.
  i=patch(i,'  const target=charge||ext',`  const depotSite=sites.find(o=>o.structureType===STRUCTURE_STORAGE)
  const courier=own.find(c=>c.memory.role==='q')
  if(level>=4&&!room.storage&&!depotSite&&!Memory.alert15&&!paving&&!building&&economy>=8){
    const p=extensionSite(state,sp,home,P,busy)
    if(p&&room.createConstructionSite(p,STRUCTURE_STORAGE)===OK)building=true
  }
  const target=charge||ext||(!Memory.alert15&&depotSite)`)
  i=patch(i,"  if((target||building)&&!masons.length)return order('b',[WORK,WORK,CARRY,MOVE])",`  if(room.storage&&!courier&&room.storage.store[E]>=300&&economy>=6)
    return order('q',[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE])
  if((target||building)&&!masons.length){
    if(depotSite&&room.energyCapacityAvailable>=700)
      return order('b',[WORK,WORK,WORK,WORK,CARRY,CARRY,CARRY,MOVE,MOVE,MOVE])
    return order('b',[WORK,WORK,CARRY,MOVE])
  }`)
  i=patch(i,'  if(!contest&&economy>=8&&!road&&roads.length<budget&&stock>=250){',
    '  if(!Memory.alert15&&!contest&&economy>=8&&!road&&roads.length<budget&&stock>=250){')
  bot.infra=i;bot.adaptive=a;bot.scale=s
  return bot
}
module.exports={install}

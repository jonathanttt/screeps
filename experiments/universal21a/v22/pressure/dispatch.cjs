'use strict'
const assert=require('node:assert/strict')
const arms=['Trace','Grant','Commit','Relay']
// One tower delivery at a time. The control follows the original order of
// checks. Track the first failed check separately from the available fleet.
function select(arm,defense,trucks,protectedTruck,need,sp,now,E){
  const {tower}=defense.refill[0],s=defense.status
  const urgent=s.threats>0&&tower.store[E]<100
  const bank=sp.room.energyAvailable
  const loaded=trucks.filter(c=>c.store[E]&&c.room.name===sp.room.name)
  const outbound=loaded.filter(c=>c.memory.out)
  const free=outbound.filter(c=>urgent||c!==protectedTruck)
  const prior=outbound.find(c=>c.memory.tower===tower.id&&c.memory.dispatchAt===now-1)
  const standard=urgent||!(need>0||bank<300)||(s.towerTarget>250&&bank>=650&&tower.store[E]<400)
  const raised=s.towerTarget>250&&tower.store[E]<550&&bank>=300
  const grant=(arm==='Grant'||arm==='Relay')&&raised
  const sticky=(arm==='Commit'||arm==='Relay')&&s.towerTarget>250&&prior&&prior.memory.dispatchUntil>=now
  const probe=s.dispatch={need,bank,loaded:loaded.length,out:outbound.length,free:free.length,
    prior:!!prior,standard:!!standard,grant:!!grant,sticky:!!sticky}
  if(!standard&&!grant&&!sticky){
    probe.block=bank<300?'bank':bank<650?'budget':'ceiling'
    return
  }
  const rank=c=>(c.memory.tower===tower.id?-100:0)+Math.max(Math.abs(c.pos.x-tower.pos.x),Math.abs(c.pos.y-tower.pos.y))
  const tr=sticky?prior:free.sort((a,b)=>rank(a)-rank(b))[0]
  if(!tr){
    probe.block=!loaded.length?'empty':!outbound.length?'loading':'protected'
    return
  }
  probe.block='assigned'
  if(tr!==prior||!(tr.memory.dispatchUntil>=now))
    tr.memory.dispatchUntil=now+Math.min(40,2*Math.max(Math.abs(tr.pos.x-tower.pos.x),Math.abs(tr.pos.y-tower.pos.y))+4)
  tr.memory.dispatchAt=now
  return tr
}
function apply(base,arm){
  assert(arms.includes(arm))
  const m={...base}
  for(const key of ['defense','he_defense']){
    const from='  const urgent = defense.status.threats > 0 && tower.store[E] < 100'
    const to='  if (!truck) return'
    const a=m[key].indexOf(from),b=m[key].indexOf(to,a)
    assert(a>=0&&b>a&&m[key].split(from).length===2)
    assert(m[key].slice(a,b).includes('tower.store[E]<400'))
    const run='  const truck = ('+select.toString().replaceAll('\r\n','\n')+')('+JSON.stringify(arm)+',defense,trucks,protectedTruck,need,sp,Game.time,E)\n'
    m[key]=m[key].slice(0,a)+run+m[key].slice(b)
  }
  return m
}
module.exports={arms,select,apply}

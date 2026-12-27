'use strict'
const assert=require('node:assert/strict')

// Only the following function and the three numeric settings enter the sandbox.
function pressure({raid,focus,cut}) {
  function observe(room, enemies, record, now) {
    const values=new Map()
    let best=0, total=0, anchor=null, sources
    for (const c of enemies) {
      const work=c.getActiveBodyparts(WORK), cargo=c.store?.energy||0
      const claim=c.getActiveBodyparts(CLAIM)
      if (!work && !cargo && !claim) continue
      if (c.getActiveBodyparts(RANGED_ATTACK)||c.getActiveBodyparts(ATTACK)) continue
      let source
      if (work) {
        sources ||= room.find(FIND_SOURCES)
        source=sources.find(s=>c.pos.getRangeTo(s)<=1)
      }
      const value=(source?450+work*105:work*48)+Math.min(600,cargo*2)+claim*360
      values.set(c,value)
      total+=value
      if (value>best) { best=value; anchor=source?.pos||c.pos }
    }
    if (best>0) {
      record.prey={at:now,value:Math.min(1800,total),x:anchor.x,y:anchor.y}
    }
    return values
  }
  function prize(record,now) {
    const p=record?.prey
    return p ? Math.max(0,p.value*(1-(now-p.at)/(60+100*raid))) : 0
  }
  function priority(value,power,near) {
    if (power && near) return 0
    return Math.min(4100,value*(2+4*focus))
  }
  function overlap(c,target,force) {
    if (!focus || c.pos.getRangeTo(target)>3) return 0
    let salvo=0
    for (const ally of force) {
      if (ally!==c && !ally.spawning && ally.room.name===c.room.name && ally.pos.getRangeTo(target)<=3) {
        salvo+=ally.getActiveBodyparts(RANGED_ATTACK)*10
      }
    }
    return Math.min(1200,30*salvo)*focus
  }
  function extra(armed,value) {
    if (value<360-210*raid) return 0
    // A contested extraction site merits a pair. A lone hauler does not.
    return armed && value>=1050-650*raid ? 4 : 1
  }
  // Charge the new guard to its assigned escort room only if the spawn
  // actually accepted this order. Never use combat outcomes or enemy ledgers.
  function settle(sp,now) {
    const pending=Memory.escortReceipt
    if (!pending || pending.at>=now) return
    delete Memory.escortReceipt
    if (sp.spawning?.name!==pending.name && !Game.creeps[pending.name]) return
    const line=Memory.v13e?.outposts?.rooms?.[pending.room]
    if (line) line.coverCost=(line.coverCost||0)+pending.cost
  }
  function review(line,now) {
    if (!cut || !line.paid) return
    const a=line.flowTest ||= {at:now,paid:0,back:0,low:0,points:[]}
    if (now-a.at<50) return
    const paid=line.paid+(line.coverCost||0), back=line.back||0
    a.at=now
    a.points.push([now,paid,back])
    while(a.points.length>1 && now-a.points[1][0]>=1000) a.points.shift()
    const base=a.points[0]
    if (now-base[0]<1000) return
    a.paid=paid-base[1]
    a.back=back-base[2]
    const poor=a.paid>=600 && a.back<a.paid*(.45+cut*.65)
    a.low=poor?a.low+50:0
    if (a.low>=650-400*cut && !(line.brake>now)) {
      line.brake=now+Math.round(250+cut*500)
      a.low=0
    }
    if (a.back>=Math.max(a.paid,600) || line.brake<=now) delete line.brake
  }
  function keep(b,rooms,now) {
    if (!(rooms[b.room]?.brake>now)) return true
    return b.reason==='replace'||b.role==='rc'&&b.d?.miners>0&&!b.d.capacity
  }
  return {raid,focus,observe,prize,priority,overlap,extra,settle,review,keep}
}

function apply(modules,genes={}) {
  const params={raid:.8,focus:.8,cut:.6}
  for(const k of Object.keys(params)){
    if(genes[k]!==undefined)params[k]=genes[k]
    assert(Number.isFinite(params[k])&&params[k]>=0&&params[k]<=1,'invalid pressure gene '+k)
  }
  assert(modules.lanes&&!modules.siege)
  const m={...modules,siege:"'use strict'\nmodule.exports=("+pressure.toString().replaceAll('\r\n','\n')+")("+JSON.stringify(params)+")"}
  function patch(key,before,after) {
    assert.equal(m[key].split(before).length,2,key+' missing or ambiguous '+before)
    m[key]=m[key].replace(before,()=>after)
  }
  const block=(before,after)=>patch('block',before,after)
  block('const now=Game.time,home=sp.room.name',`const now=Game.time,home=sp.room.name
 const siege=require('siege')
 siege.settle(sp,now)`)
  block('visible[name]={clients,enemies}','visible[name]={clients,enemies,values:siege.observe(room,enemies,a,now)}')
  block('const danger=exposed&&armed>0',`const value=siege.prize(a,now)
   const urgent=armed&&clients.some(c=>visible[name].enemies.some(e=>power(e)&&c.pos.getRangeTo(e)<=5))
   const brake=Memory.v13e?.outposts?.rooms?.[name]?.brake>now
   if(brake&&!urgent)continue
   const danger=exposed&&armed>0`)
  block(`const need=danger?Math.min(6,armed+1):retaliate?3:
     funded||traffic>=(counter?120:245)||assets>230?1:0`,
    `const need=Math.max(siege.extra(armed,value),
     danger?Math.min(6,armed+1):funded||assets>230?1:0)`)
  block('bids.push({name,tag,danger,retaliate,funded,score:score+(funded?3800:0)})',
    `bids.push({name,tag,danger,retaliate,funded,value,urgent,
     score:score+(funded?3800:0)+(urgent?6400:0)+Math.min(5200,value*4*siege.raid)})`)
  block('const engaged=old&&!old.closed&&(now-old.risk<40||now-old.trade<45)',
    `const guarding=visible[m.target]?.clients.length
   const engaged=old&&!old.closed&&(siege.prize(old,now)>120||guarding&&now-old.risk<40)`)
  block('b.danger||b.retaliate||(!active.has(m.target)', 'b.danger||b.value>500&&!guarding||(!active.has(m.target)')
  block('const score=x=>(power(x)?near(x)?6200:2300:0)+Math.min(1400,worth(x))',
    `const score=x=>(power(x)?near(x)?6200:2300:0)+Math.min(1400,worth(x))+
     siege.priority(live.values.get(x)||0,power(x),near(x))+siege.overlap(c,x,force)`)
  block('if(prey&&(!clients.length||range(prey)<=8||near(prey)))',
    `if(prey&&(!clients.length||range(prey)<=8||near(prey)||live.values.get(prey)>500&&!live.enemies.some(x=>power(x)&&near(x))))`)
  block('const src=c.pos.findClosestByRange(FIND_SOURCES)',
    `const p=book[m.target].prey
     const src=siege.prize(book[m.target],now)>160 ? new RoomPosition(p.x,p.y,m.target) : c.pos.findClosestByRange(FIND_SOURCES)`)
  block('const next=force.length<3||force.length===3&&bids[0]?.danger&&visible[bids[0].name]?.clients.length?bids[0]:null',
    `const extra=bids[0]?.value>1000-700*siege.raid&&sp.room.energyCapacityAvailable>=500
 const next=force.length<3||force.length===3&&(extra||bids[0]?.danger&&visible[bids[0].name]?.clients.length)?bids[0]:null`)
  block('if(recent+cost>cap+(exposed?600:0))return',
    `const premium=next?.value&&!opening?Math.min(900*siege.raid,next.value,Math.floor(income*.12)):0
   if(recent+cost>cap+(exposed?600:0)+premium)return`)
  block('s.orders.push({tick:now,name,role,tag,cost,target:dest,victim:null})',
    `if(tag==='escort')Memory.escortReceipt={name,room:dest,at:now,cost}
 s.orders.push({tick:now,name,role,tag,cost,target:dest,victim:null})`)
  for(const k of ['u18remote','he_u18remote']){
    patch(k,'for(const [name,i] of Object.entries(rooms))review(state,name,i,now)',
      `for(const [name,i] of Object.entries(rooms)){review(state,name,i,now);require('siege').review(i,now)}`)
    patch(k,'if(ready&&!recall&&!info.until&&reach&&room&&state.delivered>state.reinvest',
      'if(ready&&!recall&&!info.until&&!(info.brake>now)&&reach&&room&&state.delivered>state.reinvest')
    patch(k,'const offer=choose(bids,',"const offer=choose(bids.filter(b=>require('siege').keep(b,rooms,now)),")
  }
  return m
}
module.exports={apply}

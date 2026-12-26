'use strict'
// Score visible, directly connected rooms. No map seed, spawn coordinates,
// enemy memory, unobserved event streams or scenario role names are injected.
const assert=require('node:assert/strict')

function observeLine(info,room,now,active){
  const m=info.market||(info.market={})
  if(room){
    const sources=room.find(FIND_SOURCES)
    const ids=new Set(sources.map(s=>s.id))
    const rivals=room.find(FIND_HOSTILE_CREEPS)
    const workers=rivals.filter(c=>c.getActiveBodyparts(WORK)>0)
    const foreign=new Set(workers.map(c=>c.id))
    m.remaining=sources.reduce((n,s)=>n+s.energy,0)
    m.capacity=sources.reduce((n,s)=>n+s.energyCapacity,0)
    m.work=workers.filter(c=>sources.some(s=>c.pos.isNearTo(s))).reduce((n,c)=>n+c.getActiveBodyparts(WORK),0)
    // The engine returns the previous tick. Ignore unattributable harvests
    // and mineral deposits. Aggregate in 10 tick bins, at most 120 ticks.
    let harvested=0
    for(const e of room.getEventLog())if(e.event===EVENT_HARVEST&&foreign.has(e.objectId)&&ids.has(e.data.targetId))harvested+=e.data.amount
    if(harvested>0){
      const start=Math.floor(now/10)*10
      const b=m.buckets||(m.buckets=[])
      if(b[b.length-1]?.[0]!==start)b.push([start,0])
      b[b.length-1][1]+=harvested
    }
    m.observed=now
  }
  if(m.buckets)m.buckets=m.buckets.filter(b=>now-b[0]<120)
  m.pressure=m.buckets?.reduce((n,b)=>n+b[1],0)||0
  if(!active){delete m.flow;return}
  // Actual unloading only. A capital outlay gets a full opportunity to pay
  // back before we assess it. Do not bill a new route for the previous one.
  const arrived=info.delivered||0,paid=info.spent||0
  const f=m.flow||(m.flow={since:now,tick:now,arrived,paid})
  if(now-f.tick>=300){
    const window=now-f.tick
    const rate=(arrived-f.arrived)/window
    f.rate=f.rate==null?rate:(f.rate+rate)/2
    f.net=arrived-f.arrived-(paid-f.paid)
    f.paid=paid;f.arrived=arrived;f.tick=now
  }
}
function valueLine(name,info,cap,now,estimate){
  const m=info.market,f=m.flow,rate=f?.rate||0
  const lines=[info.source,info.spare].filter(Boolean)
  const base=lines.reduce((n,s)=>n+Math.max(0,estimate({...info,source:s},cap).net),0)
  const pressure=m.pressure||0
  // Contested miners can deny only what they can actually collect. Budget a
  // displacement benefit for observed rival harvest, capped by remaining stock.
  const stock=m.capacity>0?m.remaining/m.capacity:0
  const denial=Math.round(Math.min(pressure*3,m.remaining||0,base*0.31))
  const recent=now-(m.observed||0)<=100
  const crowd=recent?Math.min(1300,90*(m.work||0)):0
  const stockValue=recent?Math.round(700*stock):0
  const activeAge=f?now-f.since:0
  const measured=activeAge>=600?Math.round(Math.min(1,rate/(lines.length*5))*base):base
  const income=Math.round(.52*base+.48*measured)
  const scored=income+stockValue+denial-crowd
  return {name,score:scored,pressure,remaining:m.remaining||0,denial,work:m.work||0,rate:Math.round(rate*100)/100,
    net:base,flowNet:f?.net??null,stalled:activeAge>=600&&rate<1.5,steps:info.source.steps,age:now-info.seen}
}
function selectLine(rows,prior,now,since,open,recall){
  const active=rows.find(r=>r.name===prior)
  const options=rows.slice().sort((a,b)=>b.score-a.score||a.steps-b.steps||a.name.localeCompare(b.name))
  let selected=active||options[0]
  let reason=selected?.denial?'contest':'income'
  if(recall){selected=null;reason='recall'}
  else if(!open){selected=active;reason='protect'}
  else if(!selected)reason='explore'
  else if(active&&options[0]!==active){
    const alternative=options[0]
    // Leaving means lost trips and a delayed restart. Compare against the
    // value of the active operation and its normal return over transit time.
    const toll=300+Math.round((active.steps+alternative.steps)*Math.max(2,active.rate))
    if(now-since<450)reason='cooldown'
    else if(alternative.score>active.score+toll){
      selected=alternative;reason='redirect'
    }else reason='protect'
  }
  const target=selected?.name||null
  return {target,reason,score:selected?.score||0,pressure:selected?.pressure||0,
    remaining:selected?.remaining||0,rate:selected?.rate||0,net:selected?.net||0,
    switched:!!(prior&&target&&prior!==target),options}
}
function install(modules){
  const patch=(from,to)=>{
    assert.equal(modules.u18remote.split(from).length,2,'V21.C market hook '+from)
    modules.u18remote=modules.u18remote.replace(from,()=>to)
  }
  patch('function run(sp, P, crew) {',[observeLine,valueLine,selectLine].map(f=>f.toString()).join('\n')+'\nfunction run(sp, P, crew) {')
  patch('if (path.length >= 4) continue','if (path.length >= 2) continue')
  const code=modules.u18remote
  const start=code.indexOf('  const rank = (n) => -territory.estimate')
  const end=code.indexOf('  const target = (status.target = state.target)',start)
  assert(start>0&&end>start)
  patch(code.slice(start,end),`  const previous=state.target
  const options=[]
  for(const name of names){
    const i=rooms[name]
    observeLine(i,Game.rooms[name],now,previous===name)
    if((fresh(name)||(previous===name&&keep(name)))&&territory.estimate(i,sp.room.energyCapacityAvailable).net>0){
      options.push(valueLine(name,i,sp.room.energyCapacityAvailable,now,territory.estimate))
    }
  }
  const choice=status.choice=selectLine(options,previous,now,state.selectedAt??now,open,recall)
  state.target=choice.target
  if(previous!==state.target||state.selectedAt==null)state.selectedAt=now
  if(choice.switched)state.lastChange={from:previous,to:state.target,tick:now,reason:choice.reason}
  if(Memory.v13eStatus.decision)Memory.v13eStatus.decision.territory=choice.reason
`)
  // Strictly examine unexplored exits before refreshing old rooms. A scout
  // must return to the home room before travelling to a different neighbor.
  patch('if (explore && c.room.name !== explore) {', 'if (explore && c.room.name === home) {')
  patch('      if (!target && i.source && i.delivered && i.blocked', '      if (!i.seen) return -3\n      if (!target && i.source && i.delivered && i.blocked')
  return modules
}
module.exports={install,observeLine,valueLine,selectLine}

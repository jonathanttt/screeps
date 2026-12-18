'use strict'
// Measure round trips from loaded departure until a free truck reaches the
// same dock. Waiting at the mine is demand information, not travel time.
function observe(flows,trucks) {
  const stats=Memory.fleet14||(Memory.fleet14={})
  for(const {f,team,src,stored,loaders} of flows){
    const row=stats[f.i]||(stats[f.i]={samples:0,late:0,queue:0,adjust:0,trips:0})
    if(!src||!team.length)continue
    const here=loaders.filter(t=>t.room.name===src.room.name&&t.pos.inRangeTo(f.bay,2))
    for(const t of here){
      const m=t.memory
      if(m.tripStart&&m.tripLine===f.i){
        const elapsed=Game.time-m.tripStart
        if(elapsed>2&&elapsed<400){
          row.cycle=row.trips?Math.round((row.cycle*7+elapsed)/8):elapsed
          row.trips++
        }
      }
      delete m.tripStart
    }
    row.samples++
    if(here.length>=2)row.queue++
    if(!here.length && stored>=45)row.late++
    if(row.samples>=240){
      // One step per window, bounded to a single large truck in either direction.
      // Do not turn an idle convoy into extra capacity just because its route is long.
      if(row.late>60 && row.queue<25)row.adjust=Math.min(6,row.adjust+2)
      else if(row.queue>70 && row.late<18)row.adjust=Math.max(-6,row.adjust-2)
      else if(row.adjust)row.adjust-=Math.sign(row.adjust)
      row.samples=row.queue=row.late=0
    }
  }
  for(const t of trucks){
    const m=t.memory
    if(m.out&&t.store[RESOURCE_ENERGY]&&!m.tripStart){
      m.tripLine=m.field
      m.tripStart=Game.time
    }
    if(m.tripStart && m.tripLine!==m.field)delete m.tripStart
  }
}
function goal(f,base,rate){
  const row=Memory.fleet14?.[f.i]
  if(!row)return base
  const measured=row.trips>=4?Math.ceil((row.cycle+12)*rate/50):base
  const blended=Math.round((measured+base*2)/3)+row.adjust
  const target=Math.max(6,base-6,Math.min(36,base+6,blended))
  row.goal=target
  return target
}
// Avoid spending 600 energy to cover a deficit of one or two CARRY.
// Small vehicles still take a viable load and have full speed on plains.
function bodySize(deficit){
  return deficit<=4?4:6
}
module.exports={observe,goal,bodySize}

'use strict'
// React to stranded energy, not just a long trip. A long road to an empty
// mine is never enough reason to buy another truck. Only home lines use this
// relief budget. The other two lines retain the cost/benefit reservation rule.
function observe(rows,flows,piles){
  for(const {f,src,team} of flows){
    if(f.j||!team.length||!src)continue
    const row=rows[f.i]
    if(!row)continue
    const stock=piles.reduce((sum,p)=>sum+(p.pos.inRangeTo(f.pos,1)?p.amount:0),0)
    row.stranded=stock
    row.sum=(row.sum||0)+stock
    row.observations=(row.observations||0)+1
    if(row.observations<120)continue
    const average=row.sum/row.observations
    row.sum=0
    row.observations=0
    const old=row.relief||0
    // Grow quickly under sustained losses, then ease down slowly. The first
    // extra vehicle takes time to spawn, reach the mine and complete its trip.
    if(average>900)row.relief=Math.min(18,old+6)
    else if(average>350)row.relief=Math.min(18,old+2)
    else if(average<100)row.relief=Math.max(0,old-1)
  }
}
function goal(row,f,base,regular,rate){
  if(f.j||!row.relief)return regular
  const measured=row.trips>=4?Math.ceil((row.cycle+12)*rate/50):base
  // Bound the additional investment by both observed demand and backlog.
  return Math.max(regular,Math.min(36,base+6+row.relief,Math.max(base+6,measured)))
}
module.exports={observe,goal}

'use strict'
// A road plan is weak evidence. Keep all existing checks for reservations,
// foreign units, occupied controllers, structures and non-road plans.
function hard(sites,road){
  return sites.some(s=>s.structureType!==road)
}
function choose(primary,current,rows,now){
  const active=rows.find(x=>x.name===current)
  if(active&&active.name!==primary&&!active.blocked&&active.staffed&&active.near&&
    now-active.seen<=Math.max(100,3*active.cost+45))return current
  if(!primary)return null
  const feasible=rows.filter(x=>x.name!==primary&&!x.blocked&&x.near&&x.cost<=65&&x.net>=1800&&
    now-x.seen<=80&&now>=x.pause)
  feasible.sort((a,b)=>b.net-a.net||a.cost-b.cost||a.name.localeCompare(b.name))
  return feasible[0]?.name||null
}
function offer(x){
  if(!x.fresh||x.reserve||x.stock<1800||x.cap<400||x.threat||x.pending)return
  // Do not fund the next generation of an unproductive pilot.
  if(!x.miner){
    if(x.paid>x.back&&x.paid>=800)return
    return {role:'rm',work:3,pairs:0}
  }
  if(!x.cars)return {role:'rc',pairs:4}
  if(x.cars===1&&x.back>=200&&x.age<210&&x.cycle*5>250&&x.stock>=2200)
    return {role:'rc',pairs:Math.min(5,Math.ceil((x.cycle*5-200)/50))}
}
module.exports={choose,offer,hard}

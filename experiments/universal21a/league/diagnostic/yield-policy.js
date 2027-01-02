'use strict'
// Measure what is left on accessible loading tiles and what reaches the
// actual controller bays. Game objects never persist between ticks.
function observe(state,flows,piles,stores,trucks,t){
  const prev=state.tick===t-1
  if(state.tick===t)return
  if(!prev){state.lines=[];state.n=0;state.stock=0}
  state.tick=t
  state.n++
  const alpha=1/Math.min(state.n,100)
  state.stock+=alpha*(stores.reduce((n,p)=>n+(p?.amount||0),0)-state.stock)
  for(const {f} of flows){
    const x=state.lines[f.i]||={stock:0,queue:0}
    const pile=piles.reduce((sum,p)=>sum+(p.pos.isNearTo(f.bay)&&p.pos.isNearTo(f.pos)?p.amount:0),0)
    const queue=trucks.filter(c=>!c.memory.out&&c.memory.field===f.i&&c.pos.inRangeTo(f.bay,2)).length
    x.delivery=f.delivery
    x.stock+=alpha*(pile-x.stock)
    x.queue+=alpha*(Number(queue>1)-x.queue)
  }
}
// Offer one slot per 90 ticks to prevent starving the rest of the queue.
// Neither urgent replacements nor home defense may be displaced.
function choose(state,work,lines,net,haul,sink){
  if(!state||state.n<50||!(net>0))return
  const demand=Math.min(20,Math.max(6,Math.floor(net)-1))
  const u=sink&&work+2<=demand&&(work<10||state.stock>160)
  const targets=haul?lines.map(({field,carry,mining})=>{
    const x=state.lines[field]
    if(!x||x.queue>.15||x.stock<400||mining<4)return
    const goal=Math.min(36,Math.ceil((2*x.delivery+10)/5)+(x.stock>=900?8:4))
    if(goal-carry<2)return
    return {field,ratio:carry/goal,stock:x.stock,role:'c'}
  }).filter(Boolean).sort((a,b)=>a.ratio-b.ratio||b.stock-a.stock):[]
  if(u&&(!targets.length||work<6||state.stock>300))return {role:'u'}
  if(targets.length)return targets[0]
  if(u)return {role:'u'}
}
function protect(sp,own,j,before,haul,sink){
  const now=Game.time,state=Memory.yieldState,room=sp.room,cap=room.energyCapacityAvailable
  const m=before.decision?.metrics,w=before.wartime
  if(!state||state.tick!==now-1||!before.ok||sp.spawning||cap<400||room.controller.level<3||
    room.controller.level>=8||j.floor||j.due||j.hold||j.coverBid||j.work<8||
    w?.pause||w?.restart||w?.blockRemote||m?.threats||before.defense?.deficit>0||
    !['reserve','economy','expand'].includes(before.decision?.mode))return
  if(now-(state.start||-1000)>=90)state.start=now
  if(now-state.start>=45||now-(state.paid||-1000)<90)return
  const active=own.filter(c=>c.memory.v13e&&!c.memory.remote&&c.room.name===room.name)
  const sum=(role,part,f,lead)=>active.reduce((n,c)=>n+(role.includes(c.memory.role)&&
    (f==null||c.memory.field===f)&&(c.spawning||c.ticksToLive>lead)?c.getActiveBodyparts(part):0),0)
  const work=sum(['u','w'],WORK,null,36+Math.ceil(before.paths.costs[4]*2))
  const lines=state.lines.map((x,i)=>({field:i,carry:sum(['c'],CARRY,i,32+before.paths.costs[i]),
    mining:sum(['m'],WORK,i,35+2*before.paths.costs[i])}))
  const bid=choose(state,work,lines,m?.net,haul,sink)
  if(!bid)return
  const car=bid.role==='c',n=car?Math.min(6,Math.floor(cap/100)):Math.min(5,Math.floor((cap-100)/100))
  const cost=car?n*100:n*100+(cap>=100*n+200?200:cap>=100*n+150?150:100)
  Memory.yieldBid={tick:now,haul:car,sink:!car}
  Object.assign(j,{floor:true,reason:'yield',reserve:cost,yieldJob:{...bid,n}})
}
module.exports={observe,choose,protect}

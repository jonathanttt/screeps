// Reprice after each actual order. Only living, in-flight or confirmed
// capacity changes the next bid. A stop immediately cancels any follow-up.
function portfolio(ctx,bids,n,pairs,credits,canGrow){
 const {name,team,all,info,now,power,sp}=ctx
 const tools=require('pInfra'),planner=require('pPackage')
 const cap=sp.room.energyCapacityAvailable
 const q=tools.quote(ctx)||{}
 const service=planner.infrastructure(q,credits)
 let plan=service,line=null
 if(canGrow&&cap>=650&&info.ctrl&&info.back>=1300&&info.back>=info.paid*.85&&
   now-(info.last||0)<550&&(!power||power<=ctx.guard)&&!info.foreign){
  const claimant=team.find(c=>c.memory.role==='rv'&&(c.spawning||c.ticksToLive>info.ctrl.cost+10))
  const window=claimant?Math.max(1,(claimant.ticksToLive||600)-
   (claimant.room.name===name?0:info.ctrl.cost)-20):info.reserved>info.ctrl.cost+20?info.reserved:0
  for(const l of all){
   const {d,source:src}=l
   if(l.avoid||d.cycle>200||d.trucks>=7)continue
   const inFlight=team.filter(c=>c.spawning&&c.memory.line===src.id)
   if(inFlight.length)continue
   const upgrade=!d.miners||!!src.second&&d.miners===1
   const candidate=planner.quote({cycle:d.cycle,ctrl:info.ctrl.cost,work:d.work,
    cargo:d.capacity,pairs,quality:(power ? .72 : .94)*(d.contested ? .86 : 1)*(info.strikes ? .85 : 1),
    window,upgrade,support:q,credit:credits,slots:Math.min(2,6-d.trucks)})
   if(candidate&&(!plan||candidate.gain>plan.gain)){plan=candidate;line=l}
  }
 }
 if(!plan)return
 const p={...plan,room:name,at:now}
 if(!n.package.plan||p.gain>n.package.plan.gain)n.package.plan=p
 if(plan.road||plan.escort)tools.enact({...ctx,road:!!plan.road,escort:!!plan.escort,n})
 if(!line)return
 const role=plan.next
 const count=Math.min(plan.rc/100,pairs)
 const body=role==='rv'?[CLAIM,MOVE]:role==='rm'?[WORK,WORK,WORK,WORK,WORK,CARRY,MOVE,MOVE]:
  [...Array(count).fill(CARRY),...Array(count).fill(MOVE)]
 const charge=role==='rc'?count*100:650
 const rank=role==='rv'?520:740
 bids.push({room:name,body,role,reason:'package',line:line.source.id,charge,debit:charge,
   d:line.d,gain:plan.gain,bundle:true,rank:rank+Math.min(180,plan.gain/5)})
}

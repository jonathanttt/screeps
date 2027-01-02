'use strict'
// Evaluate both deposits as one investment. Debit any planned extra transport.
// A reserver changes the *next* refill, not the amount still in the source.
// Existing miner and truck capacity expires at each unit's own remaining TTL.
function price(line,arrival,end,claim){
  const {cycle,workers,cars,regen,steps,second}=line
  if(!workers.length||!cars.length||regen<0||cycle>210||cycle<1||!Number.isFinite(regen))return null
  let first=regen
  while(first<=arrival)first+=300
  // Keep time to deposit the last load. Do not credit a refill halfway
  // through production when there is no time to reach the extra 1,500.
  const deadline=end-Math.ceil(cycle/2)
  const canAdd=second&&workers.length===1&&workers[0].power===3
  const choices=canAdd?[false,true]:[false]
  const max=Math.min(line.pairs||0,Math.ceil(Math.max(0,10*cycle-cars.reduce((s,c)=>s+c.power,0))/50))
  let best
  for(const add of choices)for(let pairs=0;pairs<=max;pairs++){
    let lift=0
    const start=add?steps*2+15+arrival:0
    const dispatch=steps+6*pairs+arrival+(add?15:0)
    for(let refill=first;refill<deadline;refill+=300){
      const last=Math.min(deadline,refill+300)
      let delivered=0
      for(let t=refill;t<last;t+=20){
        const stop=Math.min(t+20,last)
        const work=workers.reduce((n,u)=>n+(u.ttl>=stop?u.power:0),0)
        const capacity=cars.reduce((n,u)=>n+(u.ttl>=stop+Math.ceil(cycle/2)?u.power:0),t>=dispatch?pairs*50:0)
        delivered+=Math.min(10,2*(work+(add&&t>=start?2:0)),capacity/cycle)*(stop-t)
      }
      lift+=Math.max(0,delivered-1500)
    }
    const cost=(add?350:0)+pairs*100
    const gain=Math.floor(lift*line.reliability)-cost
    if(!best||gain>best.gain)best={id:line.id,gain,add,pairs,cost,lift:Math.floor(lift)}
  }
  return best
}
function quote(lines,ctrl,remaining,credit){
  const claim=!remaining
  const arrival=claim?ctrl+6:0
  const end=claim?590:remaining
  if(ctrl>120||end<=arrival||credit<(claim?650:100))return
  const bids=lines.map(l=>price(l,arrival,end,claim)).filter(x=>x&&x.gain>0)
  if(!bids.length)return
  const plain=lines.map(l=>price({...l,second:false,pairs:0},arrival,end,claim))
  // After arrival only the increase over keeping the installed workforce
  // is attributable to a new miner or truck. Before arrival pay for the whole plan.
  const options=bids.map(b=>{
    const base=plain.find(p=>p&&p.id===b.id)
    return {...b,base:base.gain,extra:b.gain-base.gain}
  }).sort((a,b)=>b.extra-a.extra||b.gain-a.gain)
  let paid=claim?650:0,gain=-paid,pick
  for(const b of options){
    if(claim)gain+=b.base
    if(b.cost&&paid+b.cost<=credit){
      paid+=b.cost
      gain+=b.extra
      pick??=b
    }
  }
  if(gain<100||!claim&&!pick)return
  return {role:claim?'rv':pick.add?'rm':'rc',pairs:pick?.pairs||0,line:(pick||options[0]).id,gain,paid,sources:options.length}
}
function offer(ctx){
  const {room,info,name,team,now,all,power,guard,bids,credits}=ctx
  if(!room||!info.ctrl||info.foreign||info.blocked||info.issue||info.until||info.brake>now||
    power>guard||info.seen!==now||now-(info.last||0)>350||info.back<Math.max(1800,info.paid)||
    !room.controller||room.controller.owner||bids.some(b=>b.room===name&&b.role==='rv'))return
  const rv=team.filter(c=>c.memory.role==='rv')
  const holder=rv.find(c=>!c.spawning&&c.room.name===name&&c.pos.isNearTo(room.controller)&&
    !c.memory.withdrawn&&c.getActiveBodyparts(CLAIM))
  if(rv.length&&!holder||info.reserved&&!holder)return
  const remaining=holder?holder.ticksToLive-5:0
  if(holder&&(!info.reserved||remaining<120))return
  const lines=[]
  for(const l of all){
    if(l.avoid||!l.d.work||!l.d.capacity||l.d.cycle<1||l.d.contested||
       team.some(c=>c.spawning&&c.memory.line===l.source.id))continue
    const src=Game.getObjectById(l.source.id)
    if(!src)continue
    const body=(role,p,unit)=>l.crew.filter(c=>!c.spawning&&!c.memory.withdrawn&&c.memory.role===role)
      .map(c=>({ttl:c.ticksToLive,power:c.getActiveBodyparts(p)*unit}))
    lines.push({id:l.source.id,cycle:l.d.cycle,steps:l.source.cost,second:!!l.source.second,
      pairs:l.d.trucks<6?Math.min(7,Math.floor(ctx.capacity/100)):0,
      regen:src.ticksToRegeneration??300,workers:body('rm',WORK,1),cars:body('rc',CARRY,50),
      reliability:power ? .65 : info.strikes ? .76 : .88})
  }
  const plan=quote(lines,info.ctrl.cost,remaining,credits)
  if(ctx.stats)ctx.stats.charterChecked=(ctx.stats.charterChecked||0)+1
  if(!plan)return
  const {role,line,gain}=plan
  if(bids.some(b=>b.line===line&&b.role===role))return
  const body=role==='rv'?[CLAIM,MOVE]:role==='rm'?[WORK,WORK,CARRY,MOVE,MOVE]:
    [...Array(plan.pairs).fill(CARRY),...Array(plan.pairs).fill(MOVE)]
  const charge=role==='rv'?650:role==='rm'?350:100*plan.pairs
  const d=all.find(l=>l.source.id===line).d
  bids.push({body,room:name,role,line,d,gain,charge,debit:charge,reason:'charter',
    charter:plan,rank:750+Math.min(300,gain/4)})
}
module.exports={price,quote,offer}

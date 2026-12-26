const {price,choose,invest,review}=require('nPrice')
const armed=c=>c.getActiveBodyparts(ATTACK)+c.getActiveBodyparts(RANGED_ATTACK)
function scout(sp,state,now){
 const home=sp.room.name,rooms=state.rooms
 const paths={[home]:[home]}, queue=[home]
 while(queue.length){
  const from=queue.shift(),path=paths[from]
  if(path.length>=3)continue
  for(const n of Object.values(Game.map.describeExits(from)||{})){
   if(!ordinary(n)||paths[n])continue
   paths[n]=[...path,n]
   const i=rooms[n]||(rooms[n]={paid:0,back:0,seen:0})
   const area=Game.rooms[n]
   if(area){
    const ctrl=area.controller,claim=ctrl?.reservation
    i.seen=now
    i.blocked=!ctrl||!!ctrl.owner
    i.foreign=!!(claim&&claim.username!==sp.owner.username)
    i.reserved=!i.foreign&&claim?claim.ticksToEnd:0
    const power=area.find(FIND_HOSTILE_CREEPS).reduce((t,c)=>t+armed(c),0)
    i.threat=power
    if(power)i.alarmAt=now
    if(!i.blocked&&(!i.checked||now-i.checked>430||i.path.join('/')!==paths[n].join('/'))){
     i.path=paths[n]
     i.issue=survey(sp,area,i)
    }
   }
   if(i.seen&&now-i.seen<500&&!i.blocked&&!i.threat)queue.push(n)
  }
 }
 return Object.keys(paths).filter(n=>n!==home)
}
function settle(c,state){
 const m=c.memory
 if(m.arrived===undefined)return
 const n=Math.max(0,m.arrived-c.store[E]),i=state.rooms[m.target]
 if(i&&n){
  i.back+=n;i.last=Game.time
  state.delivered+=n
  if(useBudget)require('fBudget').credit(m.line,n)
  if(m.trip&&m.trip<1400&&!m.withdrawn){
   const cycles=i.cycles||(i.cycles={})
   cycles[m.line]=(cycles[m.line]||m.trip)*.75+m.trip*.25
  }
 }
 if(!c.store[E]){
  delete m.leftAt;delete m.returnAt;delete m.dockAt
 }
 delete m.trip;delete m.arrived
}
// Multiple successful intents in a tick can share a Spawn. Book only the
// named creep which actually entered production in the engine.
function confirm(sp,state){
 const a=state.pendingN
 if(!a||a.at>=Game.time)return
 delete state.pendingN
 if(sp.spawning?.name!==a.name&&!Game.creeps[a.name])return
 const i=state.rooms[a.room]
 i.paid+=a.cost
 if(a.role!=='scout'){
  invest(state,i,a)
  if(a.bundle)require('pPackage').purchase(state,i,a)
  state.lastProject=a.at;state.projectCost=(state.projectCost||0)+a.cost
  state.reinvest+=(a.covered||0)
  if(a.role==='rm')i.minerAt={...(i.minerAt||{}),[a.line]:a.at}
 }
 state.spent+=a.cost
 state.last={at:a.at,room:a.room,role:a.role,reason:a.reason,cost:a.cost,gain:a.gain}
}
function run(sp,P,crew){
 unload.book={}
 const v=Memory.v13e,home=sp.room.name,now=Game.time
 if(!v.outposts||v.outposts.home!==home)v.outposts={home,rooms:{},delivered:0,spent:0,reinvest:0}
 const state=v.outposts,rooms=state.rooms
 const policy=Memory.v13eStatus.decision.remote,recall=policy==='recall'
 const units=crew.filter(c=>c.my&&c.memory.remote&&c.memory.v13e)
 const locals=crew.filter(c=>!c.memory.remote&&c.room.name===home&&!c.spawning)
 const healthy=r=>locals.filter(c=>c.memory.role===r&&c.ticksToLive>120).length
 const ready=healthy('m')>=Math.min(2,P.coords[0].length)&&healthy('c')&&(healthy('u')||healthy('w'))
 const cap=sp.room.energyCapacityAvailable,pairs=Math.min(7,Math.floor(cap/100))
 const car=[...Array(pairs).fill(CARRY),...Array(pairs).fill(MOVE)]
 const starter=cap>=450?[WORK,WORK,WORK,CARRY,MOVE,MOVE]:cap>=350?[WORK,WORK,CARRY,MOVE,MOVE]:[WORK,WORK,CARRY,MOVE]
 const cost=body=>body.reduce((n,p)=>n+BODYPART_COST[p],0)
 const s=v.remoteStatus={tick:now,phase:'survey',policy,target:null,blocked:[],roles:{},fleetD:[],activeN:[],ready:!!ready,seen:0,reserved:0,spawned:null}
 confirm(sp,state)
 const names=scout(sp,state,now)
 for(const c of units)settle(c,state)
 for(const [name,i] of Object.entries(rooms))review(state,name,i,now)
 const n=s.n={paid:state.spent,back:state.delivered,reinvest:state.reinvest,last:state.last||null,sites:[],active:s.activeN}
 Object.assign(n,{stops:state.stops||0,redirects:state.redirects||0,shifted:state.shifted||0,stop:state.stop||null,shift:state.shift||null})
 const bundle=state.bundle||(state.bundle={started:0,paid:0,rv:0,rm:0,rc:0,controlled:0})
 if(names.some(k=>rooms[k].seen===now&&rooms[k].reserved>0))bundle.controlled++
 n.package={...bundle,plan:null}
 const bids=[],groups={},fleet=[]
 const j=Memory.v21i.j
 for(const name of names){
  const info=rooms[name],room=Game.rooms[name]
  if(!info.seen)continue
  s.seen++
  if(info.blocked||info.issue||!info.source){s.blocked.push(name);continue}
  const team=units.filter(c=>c.memory.target===name&&c.memory.role!=='scout')
  const useful=team.filter(c=>!c.spawning)
  const guard=room?.find(FIND_MY_CREEPS).reduce((q,c)=>q+armed(c),0)||0
  const power=now-info.seen<=120?info.threat:0
  const risk=power>guard
  const active=team.some(c=>c.memory.role!=='rv'&&!c.memory.withdrawn)
  if(active)s.activeN.push(name)
  const reach=now-info.seen<=(active?400:160)&&
   info.path.slice(1,-1).every(k=>!rooms[k]?.blocked&&(!rooms[k]?.threat||now-rooms[k]?.seen>130))
  const all=lines(info,useful)
  groups[name]={info,all,risk,reach}
  const trial=info.period
  const receipts=trial?info.back-trial.base:0
  const proof=trial?receipts/trial.paid:0
  const proven=proof>=1||(!info.strikes&&info.back>1500&&info.back>info.paid)
  const untested=trial&&!receipts&&!proven
  const route=proven?1:Math.pow(.78,Math.max(0,info.path.length-2))
  info.cycle=0
  let stock=0,best=-Infinity
  for(const l of all){
   const src=l.source
   l.info=info;l.room=name
   if(room)l.dock=loading(room,src,{})
   const d=l.d=fleetPlan(l,info)
   info.cycle=Math.max(info.cycle,d.cycle)
   if(!info.until)s.fleetD.push(d)
   if(useBudget)require('fBudget').watch(l)
   stock+=d.ground||0
   const danger=power&&room&&room.find(FIND_HOSTILE_CREEPS).some(c=>armed(c)&&c.pos.inRangeTo(src.x,src.y,8))
   l.avoid=risk&&danger
   const quality=(risk ? .40 : power ? .75 : .94)*route*(d.contested ? .85 : 1)
   const dig=cap>=650&&info.back>=1100&&!risk?[WORK,WORK,WORK,WORK,WORK,CARRY,MOVE,MOVE]:starter
   const rate=info.foreign?0:info.reserved?10:5
   const pending=team.filter(c=>c.spawning&&c.memory.line===src.id)
   const miners=d.miners+pending.filter(c=>c.memory.role==='rm').length
   const payload=pairs*50
   const cargo=d.capacity+payload*pending.filter(c=>c.memory.role==='rc').length
   const q=price({cycle:d.cycle,steps:src.cost,work:d.work,cargo,rate,stock:d.ground||0,quality,
    miner:cost(dig),truck:cost(car),payload})
   best=Math.max(best,q.startup)
   fleet.push(l)
   if(info.until||!reach||l.avoid||d.cycle>250||cap<300)continue
   function add(role,reason,body,gain,bonus){
    const charge=cost(body)
    // A scout may identify several sources. First fund a single working
    // miner/hauler pair until its first cash receipt, then compete for scale.
    if(untested&&(trial.paid>=cost(dig)+cost(car)||
     now-trial.at<Math.max(300,d.cycle*2)&&(role==='rm'||cargo)))return
    const debit=reason==='open'&&state.lastProject?charge:0
    bids.push({role,room:name,body,gain,reason,line:src.id,charge,debit,d,
     rank:(bonus+gain/Math.max(1,body.length*3))*route+(proven?130:0)})
   }
   const order=team.some(c=>c.memory.line===src.id)
   if(!miners&&rate>0&&!pending.length&&now-(info.minerAt?.[src.id]??-500)>150){
    const reason=order?'replace':info.back?'recover':'open'
    add('rm',reason,dig,q.missing,cargo?500:80)
   }
   if(!cargo&&q.collect>0&&!miners&&!pending.length)add('rc','collect',car,q.collect,180)
   if(miners&&q.scale>0&&d.trucks<6){
    // A renewal mission takes effect before current capacity disappears.
    const due=j.due==='rc'&&j.line===src.id
    add('rc',due?'replace':'scale',car,q.scale,!cargo?900:due?400:50)
   }
  }
  if(ready&&!recall&&!info.until&&reach&&room&&info.back>0&&state.delivered>state.reinvest){
   portfolio({sp,info,name,room,all,guard,power,now,team},bids,n,pairs,state.delivered-state.reinvest,
    healthy('c')>=2&&healthy('u')&&!j.floor)
  }
  info.value=best
  info.stock=stock
  n.sites.push({name,seen:info.seen,net:best,back:info.back,paid:info.paid,threat:power,stock,
   until:info.until||0,state:info.until?'pause':!reach?'stale':risk?'danger':active?'active':'seen'})
 }
 // Preserve the historical scan even when a transit room has been lost.
 s.seen=0
 for(const [name,i] of Object.entries(rooms)){
  if(!i.seen)continue
  s.seen++
  if(i.blocked||n.sites.some(x=>x.name===name))continue
  n.sites.push({name,seen:i.seen,net:i.value??0,back:i.back,paid:i.paid,threat:i.threat||0,
   stock:i.stock||0,until:i.until||0,state:i.until?'pause':i.issue?'closed':'transit'})
 }
 n.seen=s.seen
 const credits=state.delivered-state.reinvest
 // If the first isolated trial gets wiped out, allow a fresh launch from
 // home surplus once per 500 ticks. A failed trial cannot freeze expansion.
 const retry=!s.activeN.length&&now-(state.lastProject||0)>500
 const offer=choose(bids,credits+Math.max(retry?cap:0,1000-(state.projectCost||0)))
 const previous=state.target
 const key=s.activeN.includes(previous)?previous:s.activeN[0]||offer?.room||null
 state.target=s.target=key
 s.reserved=rooms[key]?.reserved||0
 s.choice={target:key,reason:offer?.reason||'watch',switched:!!previous&&previous!==key}
 s.phase=recall?'recall':s.activeN.length?'mining':'survey'
 s.delivered=n.back;s.spent=n.paid
 const scoutUnit=units.find(c=>c.memory.role==='scout')
 const explore=names.filter(k=>!rooms[k].seen||now-rooms[k].seen>160)
  .sort(by(k=>rooms[k].seen))[0]
 s.explore=explore||null
 for(const c of units){
  if(c.spawning)continue
  const m=c.memory
  s.roles[m.role]=(s.roles[m.role]||0)+1
  if(m.role==='scout'){
   if(recall||!explore||c.room.name!==home)homeward(c,sp)
   else {m.target=explore;cross(c,explore)}
   continue
  }
  const g=groups[m.target]
  const l=g?.all.find(l=>l.source.id===m.line)||g?.all[0]
  const foes=c.room.find(FIND_HOSTILE_CREEPS)
  const intercepted=foes.some(e=>armed(e)&&e.pos.inRangeTo(c,e.getActiveBodyparts(RANGED_ATTACK)?5:2))
  if(recall||!l||!g.reach||intercepted||l.avoid||g.info.foreign&&m.role!=='rc'){
   m.withdrawn=true
   if(c.room.name!==home)homeward(c,sp)
   else if(c.store[E])unload(c,sp,locals)
   else if(c.pos.isNearTo(sp)||isEdge(c.pos))walk(c,sp.room.controller.pos,3)
   if(c.room.name===home&&!c.store[E]&&!recall&&c.ticksToLive>180){
    const next=fleet.filter(a=>groups[a.room].reach&&!a.avoid&&!a.info.until&&!a.info.foreign&&a.room!==m.target&&
     (m.role==='rc'?a.d.miners&&a.d.capacity<a.d.goal:m.role==='rm'&&!a.d.miners)).sort(by(a=>a.source.cost))[0]
    if(next){m.target=next.room;m.line=next.source.id;delete m._move;delete m.gate}
   }
   continue
  }
  delete m.withdrawn
  const src=l.source
  if(m.role==='rm'&&m.slot>0&&!src.second){
   if(c.room.name!==m.target)cross(c,m.target,src.gate)
   else walk(c,pos(m.target,src.post),3)
   continue
  }
  const source=m.role==='rm'&&m.slot&&src.second?{...src,post:src.second}:src
  work(c,sp,l.crew,locals,{...g.info,source},state,l.dock,null)
 }
 if(!ready||recall||sp.spawning||v.lastSpawn===now||v.infra?.paid===now||j.floor||sp.room.energyAvailable<50)return
 const recon=Object.values(Game.creeps).some(c=>c.memory.role==='recon')
 const next=!scoutUnit&&!recon&&explore&&now>450?{room:explore,role:'scout',body:[MOVE],gain:0,charge:50,reason:'scout'}:offer
 if(!next||next.role!=='scout'&&policy!=='open'&&
    !['route','watch','loss'].includes(Memory.v13eStatus.decision.reason))return
 const {body,room,role,line,charge,reason,gain}=next
 require('leanBank').body(body)
 const memory={role,remote:true,v13e:true,home,target:room,line}
 const commit=()=>{
  const rc=sp.spawnCreep(body,'v13e-'+role+'-'+now,{memory})
  if(rc!==OK)return rc
  state.pendingN={name:'v13e-'+role+'-'+now,at:now,room,role,line,reason,cost:charge,gain,
   bundle:!!next.bundle,covered:Math.min(charge,Math.max(0,credits))}
  s.spawned=role;v.lastSpawn=now
  return OK
 }
 if(role==='rc'&&(next.bundle||j.due==='rc'&&line===j.line))j.hold=true
 if(useBudget)require('fBudget').offer(memory,body,next.d,commit)
 else commit()
}
module.exports={run,loading,collect,assignExtra:null,priority}

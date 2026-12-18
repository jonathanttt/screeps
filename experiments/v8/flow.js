// Terrain-aware mining and delivery. A berth is a walkable map position,
// not a free structure. All resource changes go through game intents.
const P=require('plan'),E=RESOURCE_ENERGY,H='W2N2',R='W1N2'
const range=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))
const coords=P.coords[0].concat(P.coords[1])
const cost=i=>P.costs[i]
const nearest=(a,b)=>cost(a)-cost(b)
const home=[0,1].sort(nearest),foreign=[2,3].sort(nearest).slice(0,P.remoteSources)
const active=home.concat(foreign)
const pos=(a,j=0)=>new RoomPosition(a[0],a[1],j?R:H)
const parts={W:WORK,M:MOVE,C:CARRY}
const body=s=>s.split('').map(k=>parts[k])
const jobs=[],ore={},wagons={}
function add(type,source,rank,shape,first){
  const label=(source>=2?'r':'')+type
  jobs.push({label,source,rank,shape,first,key:label+source+'-'+rank})
}
const mine=i=>{
  const n=ore[i]||0
  if(n>=P.bays[i].spots.length)return
  const shape=i>=2&&n===1?'WCCM':n===2?'WCM':'WWCM'
  add('m',i,n,shape,!jobs.length&&P.pair?'WCM':null)
  ore[i]=n+1
}
const fleet=i=>{
  const d=i<2?range(coords[i],P.controllers[0]):P.costs[i]+P.spawn[0]-P.controllers[0][0]
  return Math.max(2,Math.min(i<2?6:7,Math.ceil((d*2+5)*(i<2?10:5)/150*P.fleet)))
}
const truck=i=>{
  const n=wagons[i]||0
  if(n>=fleet(i))return
  add('c',i,n,'CCCMMM',jobs.length===1?(P.pair?'CM':'CCMM'):null)
  wagons[i]=n+1
}
const chairs=[]
for(let n=0;n<5;n++)P.docks.forEach((d,k)=>{if(d.seats[n])chairs.push({group:k,seat:d.seats[n]})})
let users=0
function user(){
  if(users<Math.min(P.upgraders,chairs.length)){
    add(P.flex&&users<2?'w':'u',-1,users,'WWCM')
    users++
  }
}
const [a,b]=home
mine(a);truck(a);mine(a);truck(a);mine(b);truck(b);mine(b);truck(b)
user();user()
for(const i of home){mine(i);truck(i)}
for(const i of foreign){mine(i);truck(i)}
user();user()
for(const i of active){if(i>=2)mine(i);truck(i)}
for(let n=0;n<15;n++){
  user()
  if(n%2===0)for(const i of active)truck(i)
}
const here=(c,q)=>c.pos.isEqualTo(q)
const go=(c,q,d=0)=>{
  if(c.fatigue||c.pos.inRangeTo(q,d))return
  if(!d&&c.pos.isNearTo(q)){c.move(c.pos.getDirectionTo(q));return}
  const empty=c.memory.label.endsWith('c')&&!c.store[E]
  const swampCost=P.path==='short'?2:P.path==='dry'?34:empty?2:10
  c.moveTo(q,{range:d,plainCost:2,swampCost,maxRooms:1,reusePath:4,ignoreCreeps:false})
}
function cross(c,i,east){
  if(east&&c.pos.x===49){c.move(LEFT);return}
  if(!east&&c.pos.x===0){c.move(RIGHT);return}
  const y=P.routes[i].find(v=>v[1]===49&&v[0]===0)[2]
  const gates=P.exits.filter(g=>Math.abs(g-y)<=3)
  const half=Math.max(1,Math.floor(gates.length/2))
  const ys=east?gates.slice(0,half):gates.slice(half)
  const chosen=ys[(c.memory.rank+Math.floor(Game.time/71))%ys.length]||y
  go(c,pos([east?49:0,chosen],+!east))
}
const life=c=>c.ticksToLive||1500
module.exports.loop=function(){
  const sp=Game.spawns.Spawn1,room=sp.room,ctrl=room.controller
  const all=Object.values(Game.creeps),live=all.filter(c=>!c.spawning)
  for(const name in Memory.creeps)if(!Game.creeps[name])delete Memory.creeps[name]
  const occupied=new Set()
  for(const c of all){
    const m=c.memory
    if(life(c)>(m.label.endsWith('m')?Math.min(110,12+P.steps[m.source]*2):m.label.endsWith('c')?20:0))
      occupied.add(m.key)
  }
  const next=jobs.find(j=>!occupied.has(j.key))
  const need=next?300-sp.store[E]:0
  if(next&&!sp.spawning){
    const pattern=next.first&&Game.time<1000?next.first:next.shape
    sp.spawnCreep(body(pattern),next.label+Game.time,{memory:{...next}})
  }
  const trucks=live.filter(c=>c.memory.label.endsWith('c'))
  const workers=live.filter(c=>c.memory.source<0)
  const miners=live.filter(c=>c.memory.label.endsWith('m'))
  const assistants=new Set()
  const staff=workers.filter(c=>{
    if(c.memory.label!=='w')return true
    const i=home[c.memory.rank]
    const permanent=miners.find(m=>m.memory.source===i&&m.memory.rank===2)
    if(permanent&&permanent.pos.inRangeTo(pos(coords[i]),2))return true
    // A temporary miner rejoins the controller once relief arrives.
    if(Game.time>=850&&permanent)return true
    assistants.add(c)
    return false
  })
  const cargo=trucks.filter(c=>c.room.name===H&&c.memory.full&&c.store[E])
  const stock=room.find(FIND_DROPPED_RESOURCES).filter(o=>o.resourceType===E)
  const docks=P.docks.map(d=>pos(d.pos))
  const deposits=docks.map(q=>stock.find(o=>q.isEqualTo(o.pos)))
  const amounts=deposits.map(o=>o?o.amount:0)
  const loads=amounts.slice(), recipients=new Set()
  for(const u of staff){
    const ch=chairs[u.memory.rank],pile=deposits[ch.group]
    go(u,pos(ch.seat))
    loads[ch.group]+=u.store[E]-45
    if(pile&&amounts[ch.group]&&u.store[E]<=25&&u.pos.isNearTo(pile)&&u.pickup(pile)===OK)
      amounts[ch.group]-=Math.min(amounts[ch.group],u.store.getFreeCapacity(E))
    if(u.store[E]&&u.pos.inRangeTo(ctrl,3))u.upgradeController(ctrl)
  }
  // Keep an approaching truck committed to the same unload bay.
  for(const t of cargo)if(t.memory.dock!=null)loads[t.memory.dock]+=t.store[E]
  let demand=need
  cargo.sort((l,r)=>l.pos.getRangeTo(sp)-r.pos.getRangeTo(sp))
  for(const t of cargo){
    const m=t.memory
    if(t.pos.x===49){t.move(LEFT);continue}
    if(demand>0&&(m.dock==null||t.pos.isNearTo(sp))){
      const n=Math.min(t.store[E],demand)
      demand-=n
      if(t.pos.isNearTo(sp)){
        if(t.transfer(sp,E,n)===OK&&n===t.store[E]){
          m.full=false; delete m.dock
        }
      }else go(t,sp.pos,1)
      continue
    }
    if(m.dock==null){
      const v=docks.map((d,i)=>loads[i]+t.pos.getRangeTo(d)*4)
      m.dock=v.indexOf(Math.min(...v));loads[m.dock]+=t.store[E]
    }
    const dock=docks[m.dock]
    // Pass small loads directly to a hungry worker, otherwise share the pile.
    const hungry=staff.find(u=>u.store[E]<=12&&u.pos.isNearTo(t)&&u.pos.inRangeTo(ctrl,3)&&!recipients.has(u))
    if(hungry&&!here(t,dock)){
      const n=Math.min(t.store[E],hungry.store.getFreeCapacity(E))
      if(t.transfer(hungry,E,n)===OK){
        recipients.add(hungry)
        if(n===t.store[E]){m.full=false;delete m.dock;continue}
      }
    }
    if(here(t,dock)){
      t.drop(E);delete m.dock;m.full=false
    }else go(t,dock)
  }
  for(const i of active){
    const far=i>=2,r=far?Game.rooms[R]:room
    const bay=P.bays[i],target=pos(bay.pos,far)
    let local=miners.filter(c=>c.memory.source===i)
    for(const u of assistants)if(home[u.memory.rank]===i)local.push(u)
    const queue=[]
    for(const t of trucks.filter(c=>c.memory.source===i)){
      const m=t.memory
      if(m.full&&!t.store[E]){m.full=false;delete m.dock}
      if(m.full){if(t.room.name===R)cross(t,i,false);continue}
      if(far&&t.room.name===H){cross(t,i,true);continue}
      if(t.pos.x===0){t.move(RIGHT);continue}
      queue.push(t)
    }
    if(far){
      for(const m of local)if(m.room.name===H)cross(m,i,true)
      local=local.filter(m=>m.room.name===R)
    }
    if(!r)continue
    const source=r.find(FIND_SOURCES).find(o=>o.pos.isEqualTo(pos(coords[i],far)))
    if(!source)continue
    queue.sort((l,r)=>l.pos.getRangeTo(target)-r.pos.getRangeTo(target)||r.store[E]-l.store[E]||l.name.localeCompare(r.name))
    const t=queue[0]
    let free=t?t.store.getFreeCapacity(E):0
    if(t&&free&&t.pos.inRangeTo(target,2)){
      const pile=(far?r.find(FIND_DROPPED_RESOURCES):stock).find(o=>t.pos.isNearTo(o)&&o.pos.inRangeTo(source,1))
      if(pile&&t.pickup(pile)===OK)free-=Math.min(free,pile.amount)
    }
    for(const m of local){
      const rank=assistants.has(m)?2:m.memory.rank
      const seat=pos(bay.spots[rank],far)
      if(all.length===1&&need&&m.store[E]>=46)m.memory.firstTrip=true
      if(m.memory.firstTrip){
        if(m.pos.isNearTo(sp)){m.transfer(sp,E);delete m.memory.firstTrip;go(m,seat)}
        else go(m,sp.pos,1)
        continue
      }
      if(free&&m.store[E]&&m.pos.isNearTo(t)){
        const n=Math.min(free,m.store[E])
        if(m.transfer(t,E,n)===OK)free-=n
      }else if(!far&&m.store[E]&&demand&&m.pos.isNearTo(sp)){
        const n=Math.min(demand,m.store[E])
        if(m.transfer(sp,E,n)===OK)demand-=n
      }
      if(source.energy&&m.pos.isNearTo(source))m.harvest(source)
      go(m,seat)
    }
    if(t){
      const held=t.store.getCapacity(E)-free
      if(!free||held&&(!source.energy||life(t)<cost(i)+5)||(Game.time<400&&held>=Math.max(24,need-cost(i)))){
        t.memory.full=true
        if(far)cross(t,i,false)
        else if(need)go(t,sp.pos,1)
      }else go(t,target)
    }
    for(let j=1;j<queue.length;j++){
      const wait=bay.waits[(j-1)%bay.waits.length]
      if(wait)go(queue[j],pos(wait,far))
    }
  }
}

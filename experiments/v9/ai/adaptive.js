// Nine-room map. Keep the home workforce in service while opening, closing
// and reopening access to a scouted room. Both players run the same code.
const P = require('plan')
const E = RESOURCE_ENERGY, names = P.rooms
const transit=require('transit'),scout=require('scout'),infra=require('infra')
const dist = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
const pt = (x,y,j=0) => new RoomPosition(x,y,names[j])
const base = pt(...P.spawn), ctrl = pt(...P.controllers[0])
const wet = (p,j) => P.terrain[j][p.y*50+p.x]==='2'
function around(p,r,j) {
  const cells=[]
  for (let y=p.y-r;y<=p.y+r;y++) for (let x=p.x-r;x<=p.x+r;x++) {
    if (x<=0 || y<=0 || x>=49 || y>=49 || P.terrain[j][y*50+x]==='1') continue
    if (!j && x===base.x && y===base.y) continue
    cells.push(pt(x,y,j))
  }
  return cells
}
function by(score) { return (a,b)=>score(a)-score(b) }
function field(i) {
  const j = i>>1, pos = pt(...P.coords[j][i%2],j)
  const path = P.routes[i], end = path[path.length-1]
  const approach = pt(end[1],end[2],j)
  const start = j && transit.gates(i)[0]
  const gate = j && pt(start[1],start[2])
  const seats = around(pos,1,j), choices = around(pos,2,j)
  // A small bias towards the arrival side gives convoys entering from
  // opposite gates different loading areas, even on a narrow rock face.
  const arrival=j && transit.gates(i).slice(-1)[0]
  const dx=j && (arrival[4]===0?-1:arrival[4]===49?1:0)
  const dy=j && (arrival[5]===0?-1:arrival[5]===49?1:0)
  const offset=p=>j ? (p.x-pos.x)*(1.1*dx-1.9*dy)+(p.y-pos.y)*(1.1*dy+1.9*dx) : 0
  // A single loading tile should touch every miner and still have an entry.
  const docks = choices.map(bay=>{
    const adjacent = seats.filter(s=>dist(s,bay)===1).sort(by(s=>wet(s,j)*3+dist(s,approach)-offset(s)))
    const access = around(bay,1,j).filter(s=>dist(s,pos)>1 && dist(s,bay)>0).length
    const score = -20*Math.min(j?2:3,adjacent.length) + wet(bay,j)*5 +
      dist(approach,bay) - offset(bay) + (dist(pos,bay)<2?(j?8:2):0) + (access?0:80)
    return {bay,adjacent,score}
  }).sort(by(o=>o.score))
  const {bay,adjacent} = docks[0]
  const posts = adjacent.concat(seats.filter(s=>dist(s,bay)>1))
  const weight = P.costs[i]
  const delivery = j ? weight+dist(ctrl,gate)-dist(base,gate) :
    Math.max(dist(pos,ctrl)-3,weight-P.costs[4])
  const fleet = Math.min(7,Math.max(2,Math.ceil((delivery*2+4)*(j?5:10)*(P.fleet||1)/150)))
  return {i,j,pos,bay,posts,gate,weight,fleet}
}
const home = [field(0),field(1)].sort(by(f=>f.weight))
const remote = [field(2),field(3)].sort(by(f=>f.weight)).slice(0,P.remoteSources==null?2:P.remoteSources)
const fields = [...home,...remote]
// Reserve the outside edge of the controller square for the trucks. Workers
// are assigned inside-out so they can walk to their seats during expansion.
const area = around(ctrl,3,0)
const used = new Set(), bays = [], seats = []
for (let i=0;i<4;i++) {
  const choices = area.filter(p=>dist(p,ctrl)===3 && !used.has(p) &&
    around(p,1,0).some(q=>dist(q,ctrl)>3)).map(p=>{
    const ns=area.filter(q=>!used.has(q)&&dist(q,p)===1)
    const score=-10*ns.length+dist(p,base)*0.5+4*wet(p,0)
    return {p,ns,score}
  }).sort(by(o=>o.score))
  if (!choices.length || !choices[0].ns.length) break
  const {p,ns}=choices[0]
  bays.push(p)
  used.add(p)
  for (const q of ns.sort(by(q=>dist(q,ctrl)+wet(q,0)))) {
    used.add(q)
    seats.push({p:q,bay:i})
  }
}
const work = [WORK,WORK,CARRY,MOVE]
const truck = [CARRY,CARRY,CARRY,MOVE,MOVE,MOVE]
const roster = []
function add(role,f,slot,body) {
  const key=(f.j?'r':'')+role+f.i+'-'+slot
  roster.push({key,role,field:f.i,slot,body})
}
const mine=(f,s)=>add('m',f,s,f.j && s===1?[WORK,CARRY,CARRY,MOVE]:work)
const haul=(f,s)=>add('c',f,s,truck)
let n=0
function seat() {
  if (n>=Math.min(seats.length,P.upgraders || 14)) return
  add(n<2 && P.pioneer!==false?'w':'u',home[n%2],n,work)
  n++
}
const [a,b]=home
mine(a,0); haul(a,0); mine(a,1); haul(a,1)
mine(b,0); haul(b,0); mine(b,1); haul(b,1)
seat(); seat()
for (const f of remote) { mine(f,0); haul(f,0) }
mine(a,2); mine(b,2)
seat(); seat()
for (const f of remote) { mine(f,1); haul(f,1) }
for (let i=2;i<7;i++) {
  for (const f of fields) if (i<f.fleet) { haul(f,i); seat() }
  seat()
}
for (let i=0;i<16;i++) seat()
// Returning miners wait off the normal truck lanes. The observers and
// reservation agents keep their own movement orders.
const lanes=new Set(P.routes.flat().filter(p=>!p[0]).map(([,x,y])=>x+50*y))
const shelters=around(ctrl,6,0).filter(p=>dist(p,ctrl)>=5 &&
  !lanes.has(p.x+50*p.y) && dist(p,base)>5 && home.every(f=>dist(p,f.pos)>3) &&
  around(p,1,0).length>=7)
const go=transit.go
const travel=(c,p,f,range=0)=>go(c,p,range,f.i)
// A remote source is opened only after observation. Latch the decision until
// an opposing claim, instead of recalling trucks during every spawn trough.
function dispatch(crew,sp,intel) {
  const state=Memory.dispatch||(Memory.dispatch={mask:0})
  const ready=home.every(f=>['m','c'].every(role=>crew.some(c=>
    !c.spawning && c.memory.role===role && c.memory.field===f.i)))
  if(!intel || intel.blocked || Game.time-intel.seen>100)state.mask=0
  else if(ready)for(const [index,f] of remote.entries()){
    const threshold=Math.min(290,50+f.weight*2+index*50)
    const enough=sp.room.energyAvailable>=threshold
    const baseCrew=index && f.weight>50 ? 14 : 8
    if(crew.length>=baseCrew && enough)state.mask|=1<<f.i
  }
  return state.mask
}
function request(crew,sp,mask,order) {
  const occupied=new Set(crew.map(c=>c.memory.key))
  const next=roster.find(s=>!occupied.has(s.key) && (s.field<2 || mask&(1<<s.field)))
  const costOf=body=>body.reduce((n,k)=>n+BODYPART_COST[k],0)
  const room=sp.room
  let body,name,memory
  if(scout.needed(crew)){
    body=[MOVE];name='s-'+P.rooms[0]+'-'+Game.time;memory={scout:true}
  }else if(order && (!next || roster.indexOf(next)>=10) && costOf(order.body)<=room.energyCapacityAvailable){
    body=order.body;name=order.name;memory=order.memory
  }else if(next){
    const {key,role,field,slot}=next
    body=next.body
    if(next===roster[1] && (Game.time<500 || crew.length<=2))body=[CARRY,MOVE]
    name=key+'-'+Game.time;memory={key,role,field,slot}
  }
  const cost=body?costOf(body):0
  if(body && !sp.spawning && room.energyAvailable>=cost)sp.spawnCreep(body,name,{memory})
  const refill=sp.store.getFreeCapacity(E)
  return Math.min(refill,Math.max(Memory.infra?.need||0,cost-room.energyAvailable,
    Game.time>300 && sp.store[E]<100?refill:0))
}
module.exports.loop = function() {
  const sp=Game.spawns.Spawn1, controller=sp.room.controller
  const crew=Object.values(Game.creeps).filter(c=>!c.memory.infra&&!c.memory.scout)
  for (const name in Memory.creeps) if (!Game.creeps[name]) delete Memory.creeps[name]
  const intel=scout.observe(sp)
  const mask=dispatch(crew,sp,intel)
  const open=i=>i<2||!!(mask&(1<<i))
  const order=infra.run({sp,crew,P,home,remote,intel})
  let need=request(crew,sp,mask,order)
  const live=crew.filter(c=>!c.spawning)
  const workers=[], miners=[], trucks=[]
  for (const c of live) {
    const m=c.memory
    if(!open(m.field)){
      // Stand down miners and bring every vehicle back, including units
      // currently transiting a third room. Use liberated trucks at home.
      if(c.room.name!==names[0]){go(c,base,2,m.field);continue}
      if(m.role==='m'){
        if(c.store[E] && sp.store.getFreeCapacity(E)>0){
          if(c.pos.isNearTo(sp))c.transfer(sp,E)
          else go(c,base,1)
        }else if(shelters.length)go(c,shelters[(2*(m.field-2)+m.slot)%shelters.length])
        else go(c,ctrl,6)
        continue
      }
      m.field=home[m.slot%2].i
      m.out=!!c.store[E]
      delete m.dock
    }
    if (m.role==='c') trucks.push(c)
    else if (m.role==='m') miners.push(c)
    else if (m.role==='w' && !m.graduated &&
      !crew.some(k=>k.memory.role==='m' && k.memory.field===m.field && k.memory.slot===2))
      miners.push(c)
    else { m.graduated=true; workers.push(c) }
  }
  const piles=sp.room.find(FIND_DROPPED_RESOURCES).filter(p=>p.resourceType===E)
  const flows=fields.map(f=>{
    const room=Game.rooms[names[f.j]]
    const src=room && room.find(FIND_SOURCES).find(s=>s.pos.isEqualTo(f.pos))
    const team=miners.filter(c=>c.memory.field===f.i)
    const stored=team.reduce((n,m)=>n+m.store[E],0)
    return {f,src,team,stored,loaders:[]}
  })
  // Return empty vehicles to a productive field with the smallest share of
  // its desired fleet. Include full trucks still en route in the allocation.
  const allocation=[0,0,0,0]
  for (const c of trucks) allocation[c.memory.field]++
  for (const c of trucks) {
    const m=c.memory
    const cross=m.key.startsWith('rc') && mask!==0
    if (!c.store[E] && (m.out || (cross && m.field<2))) {
      m.out=false; delete m.dock
      allocation[m.field]--
      const candidates=flows.filter(d=>d.team.length && open(d.f.i) && !!d.f.j===!!cross)
      const rank=d=>allocation[d.f.i]/d.f.fleet - d.stored/650 +
        (d.src && !d.src.energy && !d.stored ? .4:0) + (m.field===d.f.i?0:.08)
      if (candidates.length) m.field=candidates.sort(by(rank))[0].f.i
      allocation[m.field]++
    }
    if (!c.store.getFreeCapacity(E)) m.out=true
    if (!m.out) flows.find(d=>d.f.i===m.field).loaders.push(c)
  }
  for (const {f,src,team,loaders} of flows) {
    const local=loaders.filter(t=>t.room.name===names[f.j])
      .sort(by(t=>dist(t.pos,f.bay)-t.store[E]/200))
    const active=local[0]
    for (const t of loaders) {
      if (t!==active && t.room.name===names[f.j]) go(t,f.bay,2)
      else travel(t,f.bay,f)
    }
    let free=active ? active.store.getFreeCapacity(E):0
    if (active && free) {
      const drop=active.room.find(FIND_DROPPED_RESOURCES).find(p=>p.resourceType===E && active.pos.isNearTo(p))
      if (drop && active.pickup(drop)===OK) free-=Math.min(free,drop.amount)
    }
    for (const m of team) {
      let post=f.posts[m.memory.role==='w'?2:m.memory.slot]
      if(f.j && src && m.room.name===names[1]){
        const free=p=>!m.room.lookForAt(LOOK_CREEPS,p).some(c=>!c.my)
        if(!free(post))post=f.posts.find(p=>free(p)&&p.isNearTo(f.bay)&&!team.some(t=>t.pos.isEqualTo(p)))||post
      }
      if (!src || m.room.name!==names[f.j]) { travel(m,post,f); continue }
      // Bootstrap the first light truck from one short trip if necessary.
      if (!f.j && !trucks.length && need && (m.memory.shuttle || m.store[E]>=Math.min(48,need))) {
        if (m.pos.isNearTo(sp)) {
          m.transfer(sp,E,Math.min(need,m.store[E]))
          m.memory.shuttle=false; go(m,post)
        } else { m.memory.shuttle=true; go(m,sp.pos,1) }
        continue
      }
      go(m,post)
      let space=m.store.getFreeCapacity(E)
      if (free && m.store[E] && m.pos.isNearTo(active)) {
        const amount=Math.min(free,m.store[E])
        if (m.transfer(active,E,amount)===OK) { free-=amount; space+=amount }
      }
      if (src.energy && space>=m.getActiveBodyparts(WORK)*HARVEST_POWER && m.pos.isNearTo(src)) m.harvest(src)
    }
    if (active) {
      const have=active.store.getCapacity(E)-free
      const finance=need && !f.j && have>=Math.max(36,need-dist(active.pos,base)) && Game.time<700
      if (have && (free<=4 || finance || !src.energy || active.ticksToLive<f.weight+15)) active.memory.out=true
    }
  }
  const received=new Set()
  const stores=bays.map(bay=>piles.find(p=>p.pos.isEqualTo(bay)))
  const assigned=bays.map((p,i)=>(stores[i]?.amount||0)+
    workers.filter(w=>seats[w.memory.slot].bay===i).reduce((n,u)=>n+u.store[E],0))
  for (const tr of trucks.sort(by(t=>dist(t.pos,base)))) {
    if (!tr.memory.out) continue
    const m=tr.memory, f=fields.find(o=>o.i===m.field), cargo=tr.store[E]
    if (tr.room.name!==names[0]) { travel(tr,base,f,1); continue }
    if (need && cargo) {
      const n=Math.min(need,cargo)
      need-=n
      if (!tr.pos.isNearTo(sp)) go(tr,base,1)
      else if (tr.transfer(sp,E,n)===OK && n===cargo) travel(tr,f.bay,f)
      continue
    }
    const available=bays.map((p,i)=>i).filter(i=>workers.some(u=>seats[u.memory.slot].bay===i))
    if (!available.length) { go(tr,base,2); continue }
    if (!available.includes(m.dock)) m.dock=available.sort(by(i=>assigned[i]+dist(tr.pos,bays[i])*2))[0]
    const dock=bays[m.dock]
    assigned[m.dock]+=cargo
    const peer=workers.filter(u=>!received.has(u) && tr.pos.isNearTo(u) &&
      u.pos.inRangeTo(controller,3) && u.store[E]<=36).sort(by(u=>u.store[E]))[0]
    if (peer && cargo) {
      const n=Math.min(cargo,peer.store.getFreeCapacity(E))
      if (tr.transfer(peer,E,n)===OK) {
        received.add(peer)
        if (n===cargo) { travel(tr,f.bay,f); continue }
        go(tr,dock); continue
      }
    }
    if (tr.pos.isEqualTo(dock)) { tr.drop(E); travel(tr,f.bay,f) }
    else go(tr,dock)
  }
  for (const u of workers) {
    const seat=seats[u.memory.slot]
    go(u,seat.p)
    if (u.store[E]<26 && !received.has(u)) {
      const pile=piles.find(p=>u.pos.isNearTo(p))
      if (pile && u.pickup(pile)===OK) received.add(u)
    }
    if (u.store[E]>=18) {
      const dry=workers.find(c=>c!==u && c.store[E]<=6 && u.pos.isNearTo(c) && !received.has(c))
      if (dry && u.transfer(dry,E,Math.floor(u.store[E]/2))===OK) received.add(dry)
    }
    if (u.store[E] && u.pos.inRangeTo(controller,3)) u.upgradeController(controller)
  }
}

// A two-room colony. Keep the production posts fixed, but dispatch the empty
// trucks and choose unloading points from current demand each trip.
const P = require('plan')
const E = RESOURCE_ENERGY, names = ['W2N2','W1N2']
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
  const gate = j && path.find(a=>a[0]===0 && a[1]===49)[2]
  const seats = around(pos,1,j), choices = around(pos,2,j)
  // A single loading tile should touch every miner and still have an entry.
  const docks = choices.map(bay=>{
    const adjacent = seats.filter(s=>dist(s,bay)===1).sort(by(s=>wet(s,j)*3+dist(s,approach)))
    const access = around(bay,1,j).filter(s=>dist(s,pos)>1 && dist(s,bay)>0).length
    const score = -20*Math.min(j?2:3,adjacent.length) + wet(bay,j)*5 +
      dist(approach,bay) + (dist(pos,bay)<2?2:0) + (access?0:80)
    return {bay,adjacent,score}
  }).sort(by(o=>o.score))
  const {bay,adjacent} = docks[0]
  const posts = adjacent.concat(seats.filter(s=>dist(s,bay)>1))
  const weight = P.costs[i]
  const delivery = j ? weight+dist(ctrl,pt(49,gate))-dist(base,pt(49,gate)) :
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
const work = [WORK,WORK,CARRY,MOVE], light = [WORK,CARRY,MOVE]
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
function go(c,p,range=0) {
  if (c.fatigue || c.pos.inRangeTo(p,range)) return
  if (!c.pos.x && c.room.name===names[1]) { c.move(RIGHT); return }
  if (c.pos.x===49 && c.room.name===names[0]) { c.move(LEFT); return }
  const empty=c.memory.role==='c' && !c.store[E]
  c.moveTo(p,{range,maxRooms:1,reusePath:4,plainCost:1,swampCost:empty?1:5})
}
function travel(c,p,f,range=0) {
  if (p.roomName===c.room.name) return go(c,p,range)
  if (c.room.name===names[0]) go(c,pt(49,f.gate))
  else {
    const y=P.exits.includes(f.gate+1)?f.gate+1:f.gate-1
    go(c,pt(0,P.exits.includes(y)?y:f.gate,1))
  }
}
function request(crew,sp) {
  const occupied = new Set(crew.map(c=>c.memory.key))
  const next = roster.find(s=>!occupied.has(s.key))
  if (!next || Game.time>=(P.retireAt||10000)) return 0
  let body=next.body
  if (Game.time<500 && next===roster[0] && P.pair) body=light
  if (Game.time<500 && next===roster[1]) body=[CARRY,MOVE]
  const cost=body.reduce((s,k)=>s+BODYPART_COST[k],0)
  if (!sp.spawning && sp.store[E]>=cost) {
    const {key,role,field,slot}=next
    sp.spawnCreep(body,key+'-'+Game.time,{memory:{key,role,field,slot}})
  }
  return Math.max(0,cost-sp.store[E])
}
module.exports.loop = function() {
  const sp=Game.spawns.Spawn1, controller=sp.room.controller
  const crew=Object.values(Game.creeps)
  for (const name in Memory.creeps) if (!Game.creeps[name]) delete Memory.creeps[name]
  let need=request(crew,sp)
  const live=crew.filter(c=>!c.spawning)
  const workers=[], miners=[], trucks=[]
  for (const c of live) {
    const m=c.memory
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
    if (!c.store[E] && m.out) {
      m.out=false; delete m.dock
      allocation[m.field]--
      const candidates=flows.filter(d=>d.team.length)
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
      const post=f.posts[m.memory.role==='w'?2:m.memory.slot]
      if (!src || m.room.name!==names[f.j]) { travel(m,post,f); continue }
      // Bootstrap the first light truck from one short trip if necessary.
      if (crew.length===1 && need && (m.memory.shuttle || m.store[E]>=Math.min(48,need))) {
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

'use strict'
// Only observed movement counts as traffic. Keep the history in each
// player's Memory so reloading the JS sandbox does not change site selection.
const E=RESOURCE_ENERGY,transit=require('transit')
const key=p=>p.y*50+p.x
const span=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
function walk(c,pos,range=0) {
  if(c.fatigue||c.pos.inRangeTo(pos,range))return
  if(!range&&c.pos.isNearTo(pos))c.move(c.pos.getDirectionTo(pos))
  else c.moveTo(pos,{range,maxRooms:1,reusePath:4,ignoreCreeps:false,plainCost:2,swampCost:10})
}
function traffic(state,crew,home) {
  const occupied={}
  let stock=0
  for(const c of crew) {
    if(c.spawning||c.room.name!==home)continue
    stock+=c.store[E]
    const i=key(c.pos)
    occupied[c.name]=i
    if(c.memory.role!=='c'||state.last[c.name]===i||state.last[c.name]==null)continue
    const weight=c.store[E]?2:1
    state.heat[i]=(state.heat[i]||0)+weight
  }
  state.last=occupied
  // A moving average discounts abandoned routes, independent of map seed.
  if(++state.samples>=250) {
    for(const i in state.heat) {
      state.heat[i]=Math.floor(state.heat[i]*0.6)
      if(!state.heat[i])delete state.heat[i]
    }
    state.samples=0
  }
  return stock
}
function order(role,body) {
  return {body,name:role+'-'+Game.time,memory:{infra:true,role}}
}
function reserve(c,P,field) {
  const dest=new RoomPosition(...P.controllers[1],P.rooms[1])
  if(c.room.name!==P.rooms[1])return transit.go(c,dest,1,field)
  const ctrl=c.room.controller
  if(!ctrl)return
  if(ctrl.owner||ctrl.reservation&&ctrl.reservation.username!==c.owner.username) {
    // Never issue an attack. Stay clear of the controller while it is held.
    if(!ctrl.owner&&ctrl.reservation.ticksToEnd<c.ticksToLive)walk(c,ctrl.pos,3)
    return
  }
  if(c.pos.isNearTo(ctrl))c.reserveController(ctrl)
  else transit.go(c,dest,1,field)
}
// Prefer cheap, frequently visited tiles. Swamp paving costs five times as
// much but eliminates substantially more fatigue for each loaded trip.
function roadSite(state,room,sp,P,roads,busy) {
  let score=0,point
  for(const id in state.heat) {
    const visits=state.heat[id],x=id%50,y=Math.floor(id/50)
    if(visits<10||x<2||y<2||x>47||y>47||busy.has(+id))continue
    const p=new RoomPosition(x,y,room.name)
    if(span(p,room.controller.pos)<=3)continue
    const swamp=P.terrain[0][id]==='2',cost=swamp?1500:300
    const adjacent=roads.some(r=>p.isNearTo(r))
    const value=visits*(swamp?9:1)*(adjacent?1.8:1)/(cost*(1+span(sp.pos,p)/9))
    if(value>score){score=value;point=p}
  }
  return point
}
// Test a proposed obstacle by connecting its remaining neighbours in the
// surrounding ring. Preserve bays, all mining seats and planned paths.
function extensionSite(state,sp,home,P,busy) {
  const room=sp.room,map=P.terrain[0],blocked=new Set(busy)
  blocked.add(key(sp.pos))
  const keep=new Set((P.routes||[]).flat().filter(a=>!a[0]||a[0]===room.name).map(([,x,y])=>50*y+x))
  for(const f of home) {
    keep.add(key(f.bay))
    for(const p of f.posts)keep.add(key(p))
  }
  let winner,score=-Infinity
  for(let x=Math.max(2,sp.pos.x-5);x<=Math.min(47,sp.pos.x+5);x++)
    for(let y=Math.max(2,sp.pos.y-5);y<=Math.min(47,sp.pos.y+5);y++){
      const p=new RoomPosition(x,y,room.name),i=key(p),d=span(p,sp.pos)
      if(map[i]==='1'||busy.has(i)||keep.has(i)||d<2||state.heat[i]>=5)continue
      if(span(p,room.controller.pos)<=3||home.some(f=>span(p,f.pos)<2||span(p,f.bay)<2))continue
      const ring=[]
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        if(!a&&!b)continue
        const k=i+a*50+b
        if(map[k]!=='1'&&!blocked.has(k))ring.push({x:x+b,y:y+a})
      }
      if(ring.length<4)continue
      const linked=[ring.pop()]
      for(const q of linked)for(let k=ring.length-1;k>=0;k--)
        if(span(q,ring[k])===1)linked.push(ring.splice(k,1)[0])
      if(ring.length)continue
      const v=linked.length-4*d-(state.heat[i]||0)-Number(map[i])
      if(v>score){winner=p;score=v}
    }
  return winner
}
function service(c,target,sp,state) {
  // Workers return to the spawn for a real withdraw. Prefer complete loads
  // but do not stall on partial deliveries during a replacement wave.
  if(!target)return
  if(!c.store[E]) {
    state.need=sp.store.getFreeCapacity(E)
    if(!c.pos.isNearTo(sp)){walk(c,sp.pos,1);return}
    const n=Math.min(c.store.getFreeCapacity(E),sp.store[E])
    if(n>=Math.min(25,c.store.getCapacity(E))&&c.withdraw(sp,E,n)===OK)
      walk(c,target.pos,target.structureType===STRUCTURE_EXTENSION&&!target.progressTotal?1:3)
    return
  }
  const filling=target.structureType===STRUCTURE_EXTENSION&&!target.progressTotal
  const range=filling?1:3
  if(!c.pos.inRangeTo(target,range)){walk(c,target.pos,range);return}
  if(filling)c.transfer(target,E,Math.min(c.store[E],target.store.getFreeCapacity(E)))
  else if(target.progressTotal)c.build(target)
  else c.repair(target)
  if(c.store[E]<=10)walk(c,sp.pos,1)
}
exports.run=function({sp,crew,P,home,remote,intel}) {
  const room=sp.room,level=room.controller.level
  const state=Memory.infra||(Memory.infra={last:{},heat:{},samples:0})
  state.need=0
  const stock=traffic(state,crew,room.name)+sp.store[E]
  const own=Object.values(Game.creeps).filter(c=>c.memory.infra)
  const masons=own.filter(c=>c.memory.role==='b'),paver=own.find(c=>c.memory.role==='d')
  const agents=own.filter(c=>c.memory.role==='v')
  // Estimate arrival against the actual gate chain, including relay rooms.
  const duration=i=>{
    let x=sp.pos.x,y=sp.pos.y,t=6
    for(const [,a,b,,u,v] of transit.gates(i)||[]) {
      t+=Math.max(Math.abs(x-a),Math.abs(y-b));x=u;y=v
    }
    return t+Math.max(Math.abs(x-P.controllers[1][0]),Math.abs(y-P.controllers[1][1]))+15
  }
  const field=duration(2)<=duration(3)?2:3
  for(const c of agents)if(!c.spawning)reserve(c,P,field)
  const structures=room.find(FIND_STRUCTURES)
  const extensions=structures.filter(o=>o.structureType===STRUCTURE_EXTENSION)
  const roads=structures.filter(o=>o.structureType===STRUCTURE_ROAD)
  const sites=room.find(FIND_MY_CONSTRUCTION_SITES)
  const road=sites.find(o=>o.structureType===STRUCTURE_ROAD)
  const ext=sites.find(o=>o.structureType===STRUCTURE_EXTENSION)
  const capacity=level>=3?7:level===2?5:0
  const economy=crew.filter(c=>!c.spawning).length
  const invest=intel&&!intel.owner&&remote.length&&economy>=12
  const develop=invest&&extensions.length<capacity
  const damaged=roads.filter(o=>o.hits<o.hitsMax*0.65).sort((a,b)=>a.hits-b.hits)[0]
  const right=intel&&intel.reservation===sp.owner.username
  const expiry=intel?Math.max(0,(intel.expires||0)-Game.time):0
  const approach=duration(field)
  const contest=invest&&extensions.length>=7&&level>=3&&
    (!intel.blocked||expiry<approach)&&(!right||expiry<1200)&&
    !agents.some(c=>c.spawning||c.ticksToLive>approach+70)
  // Give the 650 energy reservation priority once the seven extensions exist.
  const battery=extensions.find(o=>o.store.getFreeCapacity(E)>0)
  const charge=contest&&battery
  const busy=new Set([...structures,...sites].map(o=>key(o.pos)))
  const budget=level>=4?8:level>=3?5:level>=2?3:1
  let paving=false,building=false
  if(!contest&&economy>=8&&!road&&roads.length<budget&&stock>=250){
    const p=roadSite(state,room,sp,P,roads,busy)
    if(p&&room.createConstructionSite(p,STRUCTURE_ROAD)===OK){busy.add(key(p));paving=true}
  }
  if(develop&&!ext&&stock>=200&&!paving){
    const p=extensionSite(state,sp,home,P,busy)
    if(p&&room.createConstructionSite(p,STRUCTURE_EXTENSION)===OK)building=true
  }
  const target=charge||ext
  if(target||contest||road||damaged)state.need=sp.store.getFreeCapacity(E)
  for(const c of masons)if(!c.spawning)service(c,target,sp,state)
  if(paver&&!paver.spawning&&!contest)service(paver,road||damaged,sp,state)
  if(contest&&!battery)return order('v',[CLAIM,MOVE])
  if((target||building)&&!masons.length)return order('b',[WORK,WORK,CARRY,MOVE])
  if(!contest&&(road||paving||damaged)&&!paver)return order('d',[WORK,CARRY,CARRY,MOVE,MOVE])
  return null
}

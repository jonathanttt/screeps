const P = require('plan')
const E = RESOURCE_ENERGY, HOME = 'W2N2', EAST = 'W1N2'
const count = Math.min(2,P.remoteSources || 0)
const nMiners = Math.min(3,P.remoteMiners || 2)
const nTrucks = Math.min(5,P.remoteHaulers || 2)
const nSeats = Math.min(5,P.remoteUpgraders || 0)
const roadLength = P.roads ? Math.min(12,P.roadLength || 3) : 0
const seats = [[28,33],[28,35],[27,34],[27,33],[27,35]]
const xy = (x,y,r=HOME) => new RoomPosition(x,y,r)
const point = (i,dx=0,dy=0) => xy((i?5:4)+dx,(i?29:21)+dy,EAST)
const usual = [WORK,WORK,CARRY,MOVE]
const roster = []
function job(type,mine,slot,body) {
  const code = 'r'+type+(slot*2+mine)
  roster.push({job:code,body,memory:{
    job:code,remote:true,role:({m:'remoteMiner',c:'remoteCarrier',u:'remoteUpgrader',b:'roadBuilder'})[type],
    mine,slot
  }})
}
for (let i=0;i<count;i++) {
  // Each neutral source regenerates five per tick on average. Three WORK
  // supply six per tick. The miners' combined holds fit one complete truck.
  job('m',i,0,usual)
  job('c',i,0,[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE])
  if (nMiners>1) job('m',i,1,[WORK,CARRY,CARRY,MOVE])
  if (nTrucks>1) job('c',i,1,[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE])
  if (!i && roadLength) job('b',i,0,[WORK,CARRY,CARRY,MOVE,MOVE])
  for (let j=2;j<nMiners;j++) job('m',i,j,usual)
  for (let j=2;j<nTrucks;j++) job('c',i,j,[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE])
  for (let j=i;j<nSeats;j+=count) job('u',i,j,usual)
}
// Start both lanes before paying for the second shift of each lane.
if(P.interleave)roster.sort((a,b)=>{
  const priority=r=>r.memory.role==='roadBuilder'?4.5:r.memory.role==='remoteUpgrader'?5+r.memory.slot:
    r.memory.slot*2+(r.memory.role==='remoteCarrier'?1:0)
  return priority(a)-priority(b)
})
function next() {
  if (!count || Game.time < (P.remoteAt == null ? 550 : P.remoteAt) ||
      Game.time >= (P.remoteEnd || 2450)) return null
  const existing = new Set(Object.values(Game.creeps).filter(c => c.memory.remote).map(c => c.memory.job))
  const q = roster.find(r => !existing.has(r.job) &&
    (r.memory.role !== 'roadBuilder' || !Memory.remoteRoadDone))
  if (!q) return null
  const name = q.job.slice(0,2)+(q.memory.role==='roadBuilder'?'':q.memory.mine)+'-'+Game.time
  return {job:q.job,name,body:q.body,memory:{...q.memory}}
}
// The two rooms are still crossed by walking onto the exit. Each leg uses
// moveTo's native pathfinder and preserves its roads (1) and obstacles (255).
// A fully mobile empty truck incurs no terrain fatigue, even in a swamp.
function walk(c,to,range=0) {
  if (c.fatigue || c.pos.inRangeTo(to,range)) return
  if (c.pos.isNearTo(to) && !range) return c.move(c.pos.getDirectionTo(to))
  const empty = c.memory.role==='remoteCarrier' && !c.store[E]
  const swampCost = P.pathMode==='short' ? 2 : P.pathMode==='dry' ? 60 : empty ? 2 : 10
  c.moveTo(to,{range,reusePath:3,maxRooms:1,ignoreCreeps:false,plainCost:2,swampCost,
    costCallback(name,matrix) {
      if (name!==HOME) return
      // A terrain swamp normally has no explicit grid entry. If a room
      // object supplied its own swamp cost, override that entry as well.
      for (const y of [25,26]) {
        const cost=matrix.get(43,y)
        if (cost!==255 && cost!==1 && (c.room.getTerrain().get(43,y)&TERRAIN_MASK_SWAMP))
          matrix.set(43,y,swampCost)
      }
    }
  })
}
// Crossing is handled by the engine. Keep opposing traffic on separate
// exits and immediately walk away from the edge on entry into either room.
function east(c) {
  const i = c.memory.mine
  if (c.pos.x === 49) { c.move(LEFT); return }
  walk(c,xy(49,i?27:23))
}
function west(c) {
  if (!c.pos.x) { c.move(RIGHT); return }
  walk(c,xy(0,c.memory.mine?26:24,EAST))
}
function mineRoom(crew,room,i) {
  const src = room.find(FIND_SOURCES).find(o => o.pos.isEqualTo(point(i)))
  if (!src) return
  const local = crew.filter(c => c.memory.mine===i && c.room.name===EAST)
  const miners = local.filter(c => c.memory.role==='remoteMiner')
  const trucks = local.filter(c => c.memory.role==='remoteCarrier')
  const bay = point(i,-2)
  const waiting = []
  for (const t of trucks) {
    if (t.memory.home || (t.store[E] && (!src.energy || t.ticksToLive < 37))) {
      t.memory.home = true
      west(t)
    } else waiting.push(t)
  }
  waiting.sort((a,b) => a.pos.getRangeTo(bay)-b.pos.getRangeTo(bay) ||
    b.store[E]-a.store[E] || a.name.localeCompare(b.name))
  const t = waiting[0]
  let free = t ? t.store.getFreeCapacity(E) : 0
  if (t && free && t.pos.isNearTo(bay)) {
    const grave = room.find(FIND_TOMBSTONES).find(o=>o.store[E] && o.pos.isNearTo(t))
    if (grave && t.withdraw(grave,E)===OK) free -= Math.min(free,grave.store[E])
  }
  for (const m of miners) {
    const pos = point(i,-1,[0,i?-1:1,i?1:-1][m.memory.slot])
    walk(m,pos)
    let space = m.store.getFreeCapacity(E)
    if (free && m.store[E] && m.pos.isNearTo(t)) {
      const amount = Math.min(free,m.store[E])
      if (m.transfer(t,E,amount)===OK) { free-=amount; space+=amount }
    }
    const power = m.memory.slot===1 ? 2 : 4
    if (space>=power && src.energy && m.pos.isNearTo(src)) m.harvest(src)
  }
  if (t) {
    const cargo = t.store.getCapacity(E)-free
    const threshold = Math.min(t.store.getCapacity(E),P.remoteLoad || 150)
    if (cargo >= threshold || (cargo && !src.energy && !miners.some(m => m.store[E]))) {
      t.memory.home = true
      west(t)
    } else walk(t,bay)
  }
  // A separate queue leaves the westbound diagonal out of the bay open.
  for (let j=1;j<waiting.length;j++) walk(waiting[j],point(i,-2-(j%2), (i?1:-1)*Math.ceil(j/2)))
}
// Sample actual crossings rather than counting ticks spent recovering
// fatigue. Loaded trips and swamp tiles have the greatest paving benefit.
function traffic(home) {
  const hits = Memory.remoteTraffic || (Memory.remoteTraffic={})
  for (const t of home) {
    if (t.memory.role!=='remoteCarrier') continue
    const {x,y}=t.pos, key=50*y+x
    if (key===t.memory.lastTile) continue
    t.memory.lastTile=key
    if (x>=32 && x<=47) hits[key]=(hits[key]||0)+(t.store[E]?3:1)
  }
  return hits
}
function roadWork(sp,builder,hits) {
  if (!builder || !roadLength) return null
  const room=sp.room, terrain=room.getTerrain()
  const roads=room.find(FIND_STRUCTURES).filter(s=>s.structureType===STRUCTURE_ROAD)
  if (roads.length>=roadLength) {
    Memory.remoteRoadDone=true
    if (builder.store[E]) {
      if (builder.pos.inRangeTo(room.controller,3)) builder.upgradeController(room.controller)
      else walk(builder,xy(28,36))
    } else walk(builder,xy(36,31))
    return null
  }
  const site=room.find(FIND_MY_CONSTRUCTION_SITES).find(s=>s.structureType===STRUCTURE_ROAD)
  let target=site && site.pos
  if (!target) {
    let score=0
    for (const key in hits) {
      const x=key%50,y=Math.floor(key/50)
      const weight=hits[key]*((terrain.get(x,y)&TERRAIN_MASK_SWAMP)?6:1)
      if (weight<=score || roads.some(s=>s.pos.x===x && s.pos.y===y)) continue
      target=xy(x,y)
      score=weight
    }
    if (!target) return null
    room.createConstructionSite(target.x,target.y,STRUCTURE_ROAD)
  }
  // Build from a neighbouring tile off the main line. Even at the pass
  // both loaded lanes can transfer energy directly to the builder.
  const {x,y}=target
  const stands=[[-1,1],[-1,-1],[1,1],[1,-1],[-1,0],[1,0],[0,1],[0,-1]]
    .map(([dx,dy])=>xy(x+dx,y+dy))
    .filter(p=>!(terrain.get(p.x,p.y)&TERRAIN_MASK_WALL))
  const cost=p=>(hits[50*p.y+p.x]||0)+((terrain.get(p.x,p.y)&TERRAIN_MASK_SWAMP)?100:0)
  stands.sort((a,b)=>cost(a)-cost(b))
  if (stands.length) walk(builder,stands[0])
  if (site && builder.store[E] && builder.pos.inRangeTo(site,3)) builder.build(site)
  return builder
}
function run(sp,need=0) {
  if (!count) return 0
  const crew = Object.values(Game.creeps).filter(c => c.memory.remote && !c.spawning)
  if (!crew.length) return 0
  const room = sp.room, eastRoom = Game.rooms[EAST]
  if (eastRoom) for (let i=0;i<count;i++) mineRoom(crew,eastRoom,i)
  const dock = xy(28,34), fallback = xy(...(P.docks || [[23,30],[27,31]])[1])
  const home = crew.filter(c => c.room.name===HOME)
  const workers = home.filter(c=>c.memory.role==='remoteUpgrader')
  const piles = room.find(FIND_DROPPED_RESOURCES).filter(p=>p.resourceType===E)
  const stock = piles.find(p=>p.pos.isEqualTo(dock))
  let left = stock ? stock.amount : 0
  const hits=roadLength && !Memory.remoteRoadDone ? traffic(home) : {}
  let builder = roadWork(sp,home.find(c => c.memory.role==='roadBuilder'),hits)
  let supplied = 0
  for (const u of workers) {
    walk(u,xy(...seats[u.memory.slot]))
    if (left && u.pos.isNearTo(stock) && u.store[E]<=24 && u.pickup(stock)===OK)
      left -= Math.min(left,u.store.getFreeCapacity(E))
    if (u.store[E] && u.pos.inRangeTo(room.controller,3)) u.upgradeController(room.controller)
  }
  const recipients=new Set()
  for (const t of home) {
    if (t.memory.role==='remoteMiner') { east(t); continue }
    if (t.memory.role!=='remoteCarrier') continue
    if (!t.store[E]) { t.memory.home=false; delete t.memory.delivery; east(t); continue }
    if (t.pos.x===49) { t.move(LEFT); continue }
    if (builder && t.pos.isNearTo(builder) && builder.store.getFreeCapacity(E)>=25) {
      const n = Math.min(t.store[E],builder.store.getFreeCapacity(E))
      if (t.transfer(builder,E,n)===OK) {
        builder=null
        if (n===t.store[E]) east(t)
        else walk(t,dock,1)
        continue
      }
    }
    if (builder && !builder.store[E] && t.pos.inRangeTo(builder,3)) {
      walk(t,builder.pos,1)
      continue
    }
    if (need>supplied && P.remoteSpawn!==false && t.pos.y<=28) {
      if (t.pos.isNearTo(sp)) {
        const amount = Math.min(need-supplied,t.store[E])
        if (t.transfer(sp,E,amount)===OK) {
          supplied+=amount
          if (amount===t.store[E]) east(t)
          else walk(t,workers.length ? dock : fallback)
        }
      } else walk(t,sp.pos,1)
      continue
    }
    if (!t.memory.delivery) t.memory.delivery = workers.length && left<(P.remoteBuffer || 150) ? 'remote' : 'local'
    const target = t.memory.delivery==='remote' ? dock : fallback
    // Unload to an adjacent seat before reaching the dock. A partial
    // load gets a few turns at the dock, then becomes shared ground stock.
    if(P.handoff && target===dock && t.pos.inRangeTo(dock,2)){
      const at=t.pos.isEqualTo(dock)
      t.memory.wait=at?(t.memory.wait||0)+1:0
      const u=workers.filter(u=>u.pos.isNearTo(t)&&u.store[E]<42&&!recipients.has(u))
        .sort((a,b)=>a.store[E]-b.store[E])[0]
      if(u && t.memory.wait<=P.handoff){
        const n=Math.min(t.store[E],u.store.getFreeCapacity(E))
        if(t.transfer(u,E,n)===OK){
          recipients.add(u)
          if(n===t.store[E])east(t)
          else if(!at)walk(t,dock)
          continue
        }
      }
    }
    if (t.pos.isEqualTo(target)) {
      t.drop(E)
      if (target===dock) left+=t.store[E]
      east(t)
    } else walk(t,target)
  }
  return supplied
}
module.exports = {next,run}

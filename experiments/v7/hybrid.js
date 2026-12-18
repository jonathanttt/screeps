const P = require('plan')
const E = RESOURCE_ENERGY, HOME = 'W2N2', EAST = 'W1N2'
const count = Math.min(2,P.remoteSources || 0)
const seats = [[28,33],[28,35],[27,34],[27,33],[27,35]]
const solo = [[28,33],[28,34],[28,35],[28,36],[27,36],[26,36],[25,36],[24,36],
  [23,36],[22,36],[27,37],[26,37],[25,37],[24,37],[23,37],[22,37]]
const xy = (x,y,r=HOME) => new RoomPosition(x,y,r)
const point = i => xy(i?5:4,i?29:21,EAST)
const n = Math.min(8,P.hybridCount || 5)
const shape = P.hybridBody || 'WCCMM'
const body = Array.from(shape,k=>({W:WORK,C:CARRY,M:MOVE})[k])
const power = body.filter(p=>p===WORK).length*2
const roster = []
function add(prefix,role,mine,slot,body) {
  const job = prefix + (slot*2+mine)
  roster.push({job,body,memory:{job,remote:true,role,mine,slot}})
}
for(let j=0;j<n;j++) for(let i=0;i<count;i++) add('rx','remoteHybrid',i,j,body)
if(count && !P.hybridSelf) for(let j=0;j<Math.min(5,P.remoteUpgraders||0);j++)
  add('ru','remoteUpgrader',j%count,j,[WORK,WORK,CARRY,MOVE])
function next() {
  if (!count || Game.time < (P.remoteAt == null ? 550 : P.remoteAt) ||
      Game.time >= (P.remoteEnd || 2450)) return null
  const existing = new Set(Object.values(Game.creeps).filter(c=>c.memory.remote).map(c=>c.memory.job))
  const q = roster.find(r=>!existing.has(r.job))
  if (!q) return null
  const name = q.job.slice(0,2)+q.memory.mine+'-'+Game.time
  return {job:q.job,name,body:q.body,memory:{...q.memory}}
}
function walk(c,to,range=0) {
  if (c.fatigue || c.pos.inRangeTo(to,range)) return
  if (c.pos.isNearTo(to) && !range) c.move(c.pos.getDirectionTo(to))
  else c.moveTo(to,{range,reusePath:3,maxRooms:1,ignoreCreeps:false})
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
// Each courier finds a free working tile. No source-side hauler or pile
// is needed. Begin travelling home on the last successful harvest intent.
function mineRoom(crew,room,i) {
  const src = room.find(FIND_SOURCES).find(o=>o.pos.isEqualTo(point(i)))
  if (!src) return
  for (const c of crew) {
    if (c.room.name!==EAST || c.memory.mine!==i || c.memory.role!=='remoteHybrid') continue
    const cap = c.store.getCapacity(E)
    const goal = Math.min(P.remoteLoad || cap,cap)
    const loaded = c.store[E]
    if (c.memory.home || loaded>=goal || (loaded && (!src.energy || c.ticksToLive<45))) {
      c.memory.home=true
      west(c)
    } else if (!c.pos.isNearTo(src)) walk(c,src.pos,1)
    else if (src.energy && c.harvest(src)===OK && loaded+Math.min(power,src.energy)>=goal) {
      c.memory.home=true
      west(c)
    }
  }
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
  let supplied = 0
  for (const u of workers) {
    walk(u,xy(...seats[u.memory.slot]))
    if (left && u.pos.isNearTo(stock) && u.store[E]<=24 && u.pickup(stock)===OK)
      left -= Math.min(left,u.store.getFreeCapacity(E))
    if (u.store[E] && u.pos.inRangeTo(room.controller,3)) u.upgradeController(room.controller)
  }
  for (const t of home) {
    if (t.memory.role!=='remoteHybrid') continue
    if (!t.store[E]) { t.memory.home=false; delete t.memory.delivery; east(t); continue }
    if (t.pos.x===49) { t.move(LEFT); continue }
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
    if (P.hybridSelf) {
      const pos = xy(...solo[t.memory.slot+ n*t.memory.mine])
      walk(t,pos)
      if (t.pos.inRangeTo(room.controller,3)) t.upgradeController(room.controller)
      continue
    }
    if (!t.memory.delivery) t.memory.delivery = workers.length && left<(P.remoteBuffer || 150) ? 'remote' : 'local'
    const target = t.memory.delivery==='remote' ? dock : fallback
    if (t.pos.isEqualTo(target)) {
      t.drop(E)
      if (target===dock) left+=t.store[E]
      east(t)
    } else walk(t,target)
  }
  return supplied
}
module.exports = {next,run}

// Call after remote.run. A true result replaces the local F1 actions this tick.
// The remote roster, movement and transfers remain under the remote module.
const E = RESOURCE_ENERGY, HOME = 'W2N2', EAST = 'W1N2'
const xy = (x,y,room=HOME) => new RoomPosition(x,y,room)
const minerBody = [WORK,WORK,CARRY,MOVE]
const truckBody = [CARRY,CARRY,CARRY,MOVE,MOVE,MOVE]
const reserveBody = [CLAIM,MOVE]
const price = reserveBody.reduce((n,k) => n+BODYPART_COST[k],0)

function walk(c,to,range=0) {
  if (c.fatigue || c.pos.inRangeTo(to,range)) return
  if (!range && c.pos.isNearTo(to)) c.move(c.pos.getDirectionTo(to))
  else c.moveTo(to,{range,reusePath:2,maxRooms:1,ignoreCreeps:false})
}
function travel(c) {
  if (c.spawning) return
  if (c.room.name === HOME) {
    // The two remote haul routes use the other four exit tiles.
    walk(c,xy(49,25))
  } else if (c.room.name === EAST) {
    if (!c.pos.x) { c.move(RIGHT); return }
    const ctrl = c.room.controller
    if (ctrl && c.pos.isNearTo(ctrl)) c.reserveController(ctrl)
    else walk(c,ctrl ? ctrl.pos : xy(12,25,EAST),1)
  }
}

// All four work positions are adjacent to their source, and within build
// range of every local site. The centre of the approach is clear for trucks.
function layout(source,side) {
  const d = side ? -1 : 1
  const at = (x,y) => xy(source.pos.x+d*x,source.pos.y+y)
  return {
    source, side, bay:at(2,0),
    posts:[at(1,0),at(1,1),at(1,-1),at(0,1)],
    pads:[at(0,-2),at(0,2),at(2,-1),at(2,1)]
  }
}
function assign(field,work) {
  const idle = work.filter(c => !c.spawning)
  // Do not evict a seated worker when a predecessor at another post expires.
  const team = []
  for (const pos of field.posts) {
    const i = idle.findIndex(c => c.pos.isEqualTo(pos))
    if (i>=0) team.push([idle.splice(i,1)[0],pos])
  }
  for (const pos of field.posts) {
    if (!idle.length || team.some(pair => pair[1]===pos)) continue
    idle.sort((a,b) => a.pos.getRangeTo(pos)-b.pos.getRangeTo(pos) ||
      b.ticksToLive-a.ticksToLive)
    team.push([idle.shift(),pos])
  }
  return team
}
function supply(sp,field,truck) {
  if (!truck) return
  const missing = sp.store.getFreeCapacity(E)
  const cargo = truck.store[E]
  if (!missing) {
    // Leave the loading tile free while a replacement walks to its post.
    walk(truck,xy(21,24))
    return
  }
  if (cargo && (truck.memory.refill || cargo>=Math.min(missing,100) || !field.source.energy)) {
    truck.memory.refill = true
    if (truck.pos.isNearTo(sp)) {
      if (truck.transfer(sp,E,Math.min(cargo,missing))===OK) {
        truck.memory.refill = false
        walk(truck,field.bay)
      }
    } else walk(truck,sp.pos,1)
    return
  }
  truck.memory.refill = false
  walk(truck,field.bay)
  return truck
}
function build(field,team,extensions,sites,truck) {
  const local = xs => xs.filter(x => field.pads.some(p => p.isEqualTo(x)))
  const open = local(sites)
  const batteries = local(extensions).map(e => ({e,free:e.store.getFreeCapacity(E)}))
  let space = truck ? truck.store.getFreeCapacity(E) : 0
  for (const [c,pos] of team) {
    walk(c,pos)
    const cargo = c.store[E], src = field.source
    let sent = 0
    if (cargo) {
      const battery = batteries.find(b => b.free && c.pos.isNearTo(b.e))
      if (battery) {
        const n = Math.min(cargo,battery.free)
        if (c.transfer(battery.e,E,n)===OK) { battery.free-=n; sent=n }
      } else if (space && c.pos.isNearTo(truck)) {
        const n = Math.min(cargo,space)
        if (c.transfer(truck,E,n)===OK) { space-=n; sent=n }
      }
    }
    // A WORK part cannot both build and mine in a tick. Empty holds mine,
    // then spend up to 10 real energy per build with two WORK parts.
    const site = open.find(o => c.pos.inRangeTo(o,3))
    if (site && !sent && cargo && (cargo>=10 || !src.energy)) c.build(site)
    else if (src.energy && c.pos.isNearTo(src) && c.store.getFreeCapacity(E)+sent>=4)
      c.harvest(src)
  }
}
function run(plan) {
  if (!plan.reserve) return false
  const sp = Game.spawns.Spawn1, room = sp.room, level = room.controller.level
  const early = level===2 && plan.reserveEarly && Game.time>=(plan.reserveEarlyAt || 1)
  if (level<3 && !early) return false
  const extensions = room.find(FIND_MY_STRUCTURES).filter(o => o.structureType===STRUCTURE_EXTENSION)
  if (early && extensions.length>=5) return false
  const local = Object.values(Game.creeps).filter(c => !c.memory.remote)
  const reserver = local.find(c => c.memory.role==='reserver')
  if (reserver) { travel(reserver); return true }
  if (level>=3 && room.energyAvailable>=price && !sp.spawning) {
    sp.spawnCreep(reserveBody,'r-'+Game.time,{memory:{job:'reserve',role:'reserver'}})
    return true
  }
  const fields = room.find(FIND_SOURCES).sort((a,b) => a.pos.x-b.pos.x).map(layout)
  const [near,far] = fields.map(f => f.pads)
  const pads = [near[0],far[0],near[1],far[1],near[2],far[2],near[3]].slice(0,early ? 5 : 7)
  const sites = room.find(FIND_MY_CONSTRUCTION_SITES).filter(o => o.structureType===STRUCTURE_EXTENSION)
  const missing = pads.find(p => !extensions.some(e=>p.isEqualTo(e)) && !sites.some(s=>p.isEqualTo(s)))
  if (missing) room.createConstructionSite(missing.x,missing.y,STRUCTURE_EXTENSION)
  const workers = fields.map(f => local.filter(c => c.memory.route===f.side &&
    (c.memory.role==='miner' || c.memory.role==='upgrader')))
  const trucks = local.filter(c => c.memory.role==='carrier')
  const [truck,...idle] = trucks.filter(c => !c.spawning).sort((a,b)=>b.ticksToLive-a.ticksToLive)
  idle.forEach((c,i) => walk(c,xy(21+i,28)))
  const teams = fields.map(f => assign(f,workers[f.side]))
  const load = teams[0].some(([c]) => c.pos.isNearTo(fields[0].bay)) || !teams[1].length ? 0 : 1
  const filling = supply(sp,fields[load],truck)
  for (const field of fields) {
    build(field,teams[field.side],extensions,sites,field.side===load ? filling : null)
  }
  // In the optional early phase the original F1 roster is still alive.
  // After RCL3 its second generation expires during the 21,000-energy build.
  // Replace local labour from actual room energy until the last site closes.
  if (!early && !sp.spawning && room.energyAvailable>=300) {
    const workLeft = fields.filter(f => pads.some(p => f.pads.includes(p) &&
      !extensions.some(e=>p.isEqualTo(e))))
    let short = workLeft.filter(f => workers[f.side].length<4)
      .sort((a,b) => workers[a.side].length-workers[b.side].length)[0]
    // After a death an outer extension may still need a worker on the
    // corresponding flank. Do not stop replacing workers until it is charged.
    if (!short) short = fields.find(f => workers[f.side].length<3 && extensions.some(e =>
      e.store.getFreeCapacity(E) && f.pads.some(p=>p.isEqualTo(e)) &&
      !teams[f.side].some(([,pos])=>pos.isNearTo(e))))
    if (!short && !workers[0].length && !workers[1].length) short = fields[0]
    if (!trucks.length && (workers[0].length || workers[1].length)) {
      sp.spawnCreep(truckBody,'c0-'+Game.time,{memory:{job:'c0',role:'carrier',route:0,slot:0}})
    } else if (short) {
      const side = short.side, slot = workers[side].length
      sp.spawnCreep(minerBody,'m'+side+'-'+Game.time,
        {memory:{job:'m'+(slot*2+side),role:'miner',route:side,slot}})
    }
  }
  return true
}
module.exports = {run}

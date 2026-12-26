'use strict'
// Local competition variants. No candidate receives opponent or live world data.
const assert = require('node:assert/strict')
function routes(plan) {
  const [home,name]=plan.rooms
  assert.deepEqual(plan.routeRooms,[home,name])
  const sources=plan.coords[1].map(([x,y],i)=>{
    const k=i+2,g=plan.fieldGates[k][0]
    assert(g[0]===home && g[3]===name)
    return {x,y,steps:plan.steps[k],cost:plan.costs[k],gate:g.slice(1,3),back:g.slice(4,6),
      post:plan.routes[k].at(-1).slice(1)}
  }).sort((a,b)=>a.cost+a.steps-b.cost-b.steps)
  return {home,name,sources}
}
function install(modules,variant,intel) {
  assert.match(variant,/^[A-F]$/)
  const known='BDF'.includes(variant), early='CDEF'.includes(variant), micro='EF'.includes(variant)
  assert.equal(!!intel,known)
  if(variant==='A')return modules
  const replace=(name,from,to)=>{
    assert.equal(modules[name].split(from).length,2,'V21.B hook drift: '+name+' '+from)
    modules[name]=modules[name].replace(from,()=>to)
  }
  const remote=(from,to)=>replace('u18remote',from,to)
  const local=(from,to)=>replace('u18adaptive',from,to)
  const site="  inspect(sp, names, state)"
  if(known){
    const intelRoute=routes(intel.plan||intel)
    // No forged visibility or hostile information. Open with a planned route,
    // replace with observed IDs and reevaluate risks on first real sight.
    remote(site,`  const prior=${JSON.stringify(intelRoute)}
  if(home===prior.home && names.includes(prior.name) && !state.rooms[prior.name]){
    state.rooms[prior.name]={planned:true,source:prior.sources[0],spare:prior.sources[1]}
  }
${site}`)
    remote('    info.seen = Game.time','    info.seen = Game.time\n    delete info.planned')
    remote('&& now - rooms[n].seen <= FRESH','&& (rooms[n].planned || now - rooms[n].seen <= FRESH)')
    remote('.filter((n) => territory.due(rooms[n], now, target))',
      '.filter((n) => !rooms[n].planned && territory.due(rooms[n], now, target))')
    replace('director','now-candidate.seen<=100','(candidate.planned || now-candidate.seen<=100)')
  }
  if(!early)return modules
  if(micro)require('../lab/intercept.cjs').install(modules)
  // Noncombatants, roads and containers are compatible with shared mining.
  // Never relax ownership, reservation, power or hostile military checks.
  const inert="o=>![STRUCTURE_ROAD,STRUCTURE_CONTAINER].includes(o.structureType)"
  const armed="c=>!c.body?.length || c.body.some(p=>p.hits>0 && ![MOVE,CARRY,WORK,CLAIM,TOUGH].includes(p.type))"
  for(const name of micro?['territory','intercept']:['territory']){
    replace(name,'room.find(FIND_HOSTILE_CREEPS)','room.find(FIND_HOSTILE_CREEPS).filter('+armed+')')
    for(const type of ['STRUCTURES','CONSTRUCTION_SITES']){
      const call='room.find(FIND_HOSTILE_'+type+')'
      replace(name,call,call+'.filter('+inert+')')
    }
  }
  // Occupied mining positions are not valid destinations. Prefer a source
  // without a competing worker, then the cheapest reachable handoff.
  remote('    for (const o of area.find(FIND_STRUCTURES))',`    for(const c of area.find(FIND_HOSTILE_CREEPS))
      if(c.getActiveBodyparts(WORK)) mask.set(c.pos.x,c.pos.y,255)
    for (const o of area.find(FIND_STRUCTURES))`)
  remote('  const sources = room.find(FIND_SOURCES).map(route).filter(Boolean)\n    .sort(by((s) => s.cost + s.steps))',`  const rivals=room.find(FIND_HOSTILE_CREEPS).filter(c=>c.getActiveBodyparts(WORK))
  const sources = room.find(FIND_SOURCES).map(route).filter(Boolean)
    .sort(by(s=>s.cost+s.steps+150*rivals.filter(c=>c.pos.isNearTo(s.x,s.y)).length))`)
  // In an active race, prefer another reachable mining seat over waiting
  // behind an opponent on the best seat.
  remote('if (!c.pos.isEqualTo(post)) return walk(c, post, 0)',`if (!c.pos.isEqualTo(post)) {
      if(c.pos.inRangeTo(post,4) && c.room.lookForAt(LOOK_CREEPS,post.x,post.y).some(t=>!t.my)){
        info.checked=0
        return
      }
      return walk(c, post, 0)
    }`)
  replace('director','level>=2 && room.energyCapacityAvailable>=450','level>=1 && room.energyCapacityAvailable>=300')
  remote('if (value <= 0 || cap < 450 || sp.room.controller.level < 2) return','if (value <= 0 || cap < 300) return')
  remote('  if (!miner) {','  if (!miner) {\n    if(cap<450)return [\'rm\',[WORK,WORK,CARRY,MOVE]]')
  remote("  const ready = healthy('m') >= Math.min(2, P.coords[0].length) && healthy('c') >= 2 && healthy('u') >= 1",
    "  const ready = healthy('m') >= 1 && healthy('c') >= 1")
  remote('    sp.room.energyAvailable < sp.room.energyCapacityAvailable ||','    sp.room.energyAvailable < 50 ||')
  remote('  if (!order) return\n  const [role, body] = order',`  if (!order) return
  const [role, body] = order
  if(role!=='scout' && (healthy('m')<Math.min(2,P.coords[0].length) ||
     (role==='rc' && team.some(c=>c.memory.role==='rc') && !healthy('u'))))return`)
  // First remote miner is a production order ahead of additional domestic
  // seats. A miner still needs a working home supply chain before departure.
  const adaptive="    if (!war.pause) require('u18adaptive').loop(spawn, plan, home, defense, war)"
  replace('main',adaptive,'')
  replace('main',"    status.tasks = require('agenda').reconcile(spawn, crew, status, d)",adaptive+"\n    status.tasks = require('agenda').reconcile(spawn, crew, status, d)")
  local('  function request(crew, sp, order) {',`  function request(crew, sp, order) {
    if (Memory.v13e.lastSpawn===Game.time) return sp.room.energyCapacityAvailable-sp.room.energyAvailable`)
  local('    if (room.controller.level >= 2)','    if (room.controller.level >= 1)')
  local('      posts = [pt(...P.posts[i])]',`      original = pt(...P.posts[i])
    // Keep the preferred pair on narrow deposits. On open ground, select a
    // common loading square touching up to three distinct production seats.
    const access = around(pos,1,0)
    const choice = around(pos,2,0).map(d=>{
      const adjacent=access.filter(s=>dist(s,d)===1).sort(by(s=>wet(s,0)*4+dist(s,original)))
      const open=around(d,1,0).some(s=>dist(s,pos)>1 && dist(s,d)===1)
      return {d,adjacent,score:(open?0:80)-20*Math.min(3,adjacent.length)+5*wet(d,0)+dist(bay,d)+dist(base,d)}
    }).sort(by(k=>k.score))[0]
    const posts = choice?.adjacent.length>=2 ? choice.adjacent.slice(0,3) : [original]`)
  local('    return { i, j: 0, pos, bay, posts, weight, delivery }','    return { i, j: 0, pos, bay:posts.length>1?choice.d:bay, posts, weight, delivery }')
  local('        const post = f.posts[0]','        const post = f.posts[m.memory.slot] || f.posts[0]')
  local('Math.min(seats.length, P.upgraders || 14)','Math.min(seats.length, 12)')
  const roster=modules.u18adaptive.slice(modules.u18adaptive.indexOf('  mine(a, 0)'),modules.u18adaptive.indexOf('  const go = transit.go'))
  local(roster,`  mine(a,0)
  haul(a,0)
  if(a.posts.length>1)mine(a,1)
  haul(a,1)
  if(b){mine(b,0);haul(b,0)}
  seat()
  if(b && b.posts.length>1)mine(b,1)
  if(b)haul(b,1)
  seat()
  for(const f of home)if(f.posts.length>2)mine(f,2)
  for(let j=2;j<6;j++){
    for(const f of home)if(j<Math.ceil((f.delivery*2+6)*10/150))haul(f,j)
    seat()
    seat()
  }
  seat()
  seat()
`)
  return modules
}
module.exports={install,routes}

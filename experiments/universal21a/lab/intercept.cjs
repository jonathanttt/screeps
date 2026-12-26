'use strict'
// Offline counterfactual only. Serialize this function into a new bot module.
const assert = require('node:assert/strict')
function policy() {
  const range = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
  const point = p => ({x:p.x,y:p.y})
  function delay(c) {
    if (!c.fatigue) return 0
    const move=c.getActiveBodyparts(MOVE)
    return move ? Math.ceil(c.fatigue/(move*2)) : 50
  }
  function path(c,info,prev) {
    const m=c.memory
    const source=m.extra && info?.spare || info?.source
    const returning=m.role==='rc' && (m.returning || c.store?.getFreeCapacity(RESOURCE_ENERGY)===0)
    const goal=returning ? source?.back : source?.post
    if (goal && c.pos.x===goal[0] && c.pos.y===goal[1]) return []
    if (goal && typeof PathFinder!=='undefined') {
      const dest=new RoomPosition(goal[0],goal[1],c.pos.roomName)
      const result=PathFinder.search(c.pos,{pos:dest,range:0},{
        maxRooms:1,maxOps:800,plainCost:2,swampCost:m.role==='rc'&&!c.store[RESOURCE_ENERGY]?2:10
      })
      if (result.path.length) return result.path.slice(0,4)
    }
    if (!prev || range(c.pos,prev)!==1) return []
    return [1,2,3,4].map(t=>({
      x:c.pos.x+t*(c.pos.x-prev.x), y:c.pos.y+t*(c.pos.y-prev.y)
    })).filter(p=>p.x>=0 && p.x<=49 && p.y>=0 && p.y<=49)
  }
  function watch(home,out,crew) {
    const mem=Memory.v13e, room=Game.rooms[out.target]
    const last=mem.intercept
    delete mem.intercept
    const s=Memory.v13eStatus.intercept={
      room:out.target || null,state:'clear',range:null,closing:null,ahead:null,withdraw:false
    }
    if (!room || room.name===home.name) return
    const enemies=room.find(FIND_HOSTILE_CREEPS)
    if (!enemies.length) return
    const foe=enemies[0], name=foe.owner?.username
    const allies=Memory.v13eDefense?.allies || []
    const team=crew.filter(c=>c.my && !c.spawning && c.memory.remote && c.memory.v13e &&
      c.memory.target===room.name && !c.memory.withdrawn && c.room.name===room.name &&
      (c.memory.role==='rm'||c.memory.role==='rc'))
    const info=out.rooms?.[room.name]
    const hard=()=>{s.state='hard';s.withdraw=true}
    if (!team.length || enemies.length!==1 || !name || !foe.id || foe.spawning ||
        name==='Source Keeper' || name==='Invader' || allies.includes(name) ||
        !foe.body?.some(p=>p.type===ATTACK && p.hits>0) ||
        foe.body.some(p=>p.boost || ![MOVE,ATTACK,TOUGH,CARRY].includes(p.type)) ||
        !room.controller || room.controller.owner || room.controller.my ||
        (room.controller.reservation && room.controller.reservation.username!==team[0].owner?.username) ||
        room.find(FIND_HOSTILE_POWER_CREEPS).length || room.find(FIND_HOSTILE_STRUCTURES).length ||
        room.find(FIND_HOSTILE_CONSTRUCTION_SITES).length || info?.retry>Game.time) return hard()
    const fresh=last?.tick===Game.time-1 && last.room===room.name && last.enemy===foe.id
    const record=mem.intercept={tick:Game.time,room:room.name,enemy:foe.id,pos:point(foe.pos),team:{}}
    const enemyDelay=delay(foe)
    if (fresh && range(last.pos,foe.pos)>1) return hard()
    const candidates=[]
    for (const c of team) {
      const id=c.id || c.name
      record.team[id]=point(c.pos)
      const prev=fresh && last.team[id]
      const dist=range(c.pos,foe.pos)
      const closing=prev ? range(prev,last.pos)-dist : null
      const toward=fresh && range(c.pos,last.pos)>dist
      const fatigue=delay(c)
      const ahead=path(c,info,prev)
      let next=null,cut=false
      for (let i=0;i<ahead.length;i++) {
        const p=ahead[i], gap=range(p,foe.pos)
        next=next==null?gap:Math.min(next,gap)
        // A stationary stranger is a hazard only if we would enter melee.
        // Otherwise require actual movement toward the estimated corridor.
        const aimed=fresh && range(p,last.pos)>gap
        const eta=1+i+fatigue
        if (gap<=1 || (aimed && gap-1+enemyDelay<=Math.min(eta+1,5))) cut=true
      }
      const near=dist<=3 || (dist<=6 && dist-1+enemyDelay<=fatigue+1)
      const closingRisk=toward && closing>0 && dist-1+enemyDelay<=4*Math.min(2,closing)+fatigue
      const state=near?'near':closingRisk?'closing':cut?'route':closing<0?'away':'watch'
      candidates.push({state,range:dist,closing,ahead:next,fatigue,enemyDelay,role:c.memory.role,
        withdraw:!!(near||closingRisk||cut)})
    }
    // A more distant but threatened truck takes priority over a safe miner.
    candidates.sort((a,b)=>Number(b.withdraw)-Number(a.withdraw)||a.range-b.range)
    Object.assign(s,candidates[0])
    s.nearest=Math.min(...candidates.map(c=>c.range))
  }
  function allow(room) {
    const s=Memory.v13eStatus?.intercept
    return s?.room===room.name && (s.state==='watch'||s.state==='away') &&
      Memory.v13e.intercept?.tick===Game.time
  }
  return {watch,allow}
}

function install(modules) {
  assert(!modules.intercept,'duplicate intercept installation')
  const replace=(code,from,to)=>{
    assert.equal(code.split(from).length,2,'V21.A hook mismatch '+from)
    return code.replace(from,()=>to)
  }
  const risk='  const r=risk(room,defense,out)'
  const observe=replace(modules.director,risk,"  require('intercept').watch(room,out,crew)\n"+risk)
  const director=replace(observe,'if (path.has(name)) route += count',
    "if (path.has(name) && !require('intercept').allow(Game.rooms[name])) route += count")
  const territory=replace(modules.territory,'  if (!units.length) return',
    "  if (!units.length || require('intercept').allow(room)) return")
  Object.assign(modules,{director,territory,intercept:"'use strict'\nmodule.exports=("+policy.toString()+")()"})
  return modules
}
module.exports={install}

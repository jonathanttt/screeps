'use strict'
// Experimental I. Operate two independent lines from C's visible survey.
const assert=require('node:assert/strict')
function lines(info,team) {
  if(!info?.source)return []
  const all=[info.source,info.spare].filter(Boolean).map(source=>({source,crew:[]}))
  for(const c of team){
    const m=c.memory
    const line=all.find(l=>l.source.id===m.line)||all[0]
    if(m.line!==line.source.id){
      m.line=line.source.id
      delete m.pickup16
      delete m._move
    }
    line.crew.push(c)
  }
  for(const line of all){
    const miners=line.crew.filter(c=>c.memory.role==='rm')
    // Older miner stays at the primary post during succession.
    miners.sort((a,b)=>a.ticksToLive-b.ticksToLive)
    miners.forEach((c,i)=>{c.memory.slot=i})
  }
  return all
}
function choose(cap,all,healthy){
  if(cap<300||!healthy('c')||!healthy('m'))return
  const orders=[]
  for(const {source,crew} of all){
    const miners=crew.filter(c=>c.memory.role==='rm'&&c.ticksToLive>source.cost+15)
    const trucks=crew.filter(c=>c.memory.role==='rc'&&c.ticksToLive>source.steps+18)
    const seats=source.second?2:1
    const work=miners.reduce((n,c)=>n+c.getActiveBodyparts(WORK),0)
    const capacity=trucks.reduce((n,c)=>n+c.getActiveBodyparts(CARRY)*CARRY_CAPACITY,0)
    const cycle=source.steps+source.cost+8
    const order=(score,role,body)=>orders.push({score,request:[role,body,source.id]})
    // At 300 energy two MOVE replace the CARRY slot: drop on harvest,
    // collect with the ordinary pile allocator. CARRY resumes at 350.
    const dig=cap>=450?[WORK,WORK,WORK,CARRY,MOVE,MOVE]:
      cap>=350?[WORK,WORK,CARRY,MOVE,MOVE]:[WORK,WORK,MOVE,MOVE]
    const pairs=Math.min(5,Math.floor(cap/100))
    const car=[...Array(pairs).fill(CARRY),...Array(pairs).fill(MOVE)]
    if(!miners.length){
      if(!trucks.length&&cycle>240)continue
      order(1,'rm',dig)
    }else if(!trucks.length)order(0,'rc',car)
    else if(healthy('u')&&healthy('m')>=3&&healthy('c')>=2){
      // Secure two seats on contested mines. Two 2-WORK miners can
      // exhaust a neutral deposit early in its regeneration window.
      if(miners.length<seats&&work<5)order(2,'rm',dig)
      if(capacity<cycle*Math.min(5,work*HARVEST_POWER)&&trucks.length<4)
        order(3+capacity/cycle,'rc',car)
    }
  }
  return orders.sort((a,b)=>a.score-b.score)[0]?.request
}
function install(modules){
  assert(!modules.u18remote.includes('function lines(info,team)'), 'dual hook drift: already installed')
  const swap=(a,b)=>{
    assert.equal(modules.u18remote.split(a).length,2,'dual hook drift '+a)
    modules.u18remote=modules.u18remote.replace(a,()=>b)
  }
  swap('function run(sp, P, crew) {', lines.toString()+'\n'+choose.toString()+'\nfunction run(sp, P, crew) {')
  swap('  info.source = sources[0] || null',`  for(const s of sources){
    // Only add a second seat if the path finder can reach it without
    // walking through our primary miner or a visible rival worker.
    const mask=masks[room.name], [x,y]=s.post, old=mask.get(x,y)
    mask.set(x,y,255)
    const other=route(Game.getObjectById(s.id))
    mask.set(x,y,old)
    if(other)s.second=other.post
  }
  info.source = sources[0] || null`)
  const from=modules.u18remote.indexOf('  const dock = target &&')
  const to=modules.u18remote.indexOf('  for (const c of units)',from)
  assert(from>0&&to>from)
  swap(modules.u18remote.slice(from,to),`  const fleet=lines(info,team)
  for(const line of fleet){
    const visible=Game.rooms[target]
    if(!visible)continue
    const dock=line.dock=loading(visible,line.source,line===fleet[0]?status:{})
    const first=priority(visible,line.source,dock,line.crew)
    if(first)units.unshift(units.splice(units.indexOf(first),1)[0])
  }
`)
  swap('    } else work(c, sp, team, locals, info, state, dock, alternate)',`    } else {
      const line=fleet.find(l=>l.source.id===m.line)||fleet[0]
      const s=line.source
      const source=m.role==='rm'&&m.slot===1&&s.second ? {...s,post:s.second} : s
      if(m.role==='rm'&&m.slot>=(s.second?2:1)){
        // Incoming replacement waits outside the occupied station.
        if(c.room.name!==target)cross(c,target,s.gate)
        else walk(c,pos(target,s.post),3)
        continue
      }
      work(c,sp,line.crew,locals,{...info,source},state,line.dock,null)
    }`)
  swap('  if (open && target && Game.rooms[target]) order = demand(sp, team, info, state)',
    `  if(open && target && (Game.rooms[target] || fresh(target))){
    order=choose(sp.room.energyCapacityAvailable,fleet,healthy)
    if(!order&&sp.room.energyCapacityAvailable>=650){
      const reserve=demand(sp,team,info,state)
      if(reserve?.[0]==='rv')order=reserve
    }
  }`)
  swap("  if (open && target && !order && !team.some(c => c.memory.role === 'rm') && fresh(target)) order = demand(sp, team, info, state)",'')
  swap("  const memory = { role, remote: true,","  const memory = { role, line:order[2], remote: true,")
  return modules
}
module.exports={install,choose,lines}

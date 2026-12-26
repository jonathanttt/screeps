'use strict'
// Research overlay. The match compiler injects these functions into u18remote.
const assert=require('node:assert/strict')

function fleetPlan(line,info){
  const {source:s,crew,dock}=line
  const miners=crew.filter(c=>c.memory.role==='rm' && c.ticksToLive>2*s.cost+28)
  const trucks=crew.filter(c=>c.memory.role==='rc')
  const work=miners.reduce((n,c)=>n+c.getActiveBodyparts(WORK),0)
  const cargo=trucks.reduce((n,c)=>n+c.store[RESOURCE_ENERGY],0)
  const capacity=trucks.reduce((n,c)=>n+(c.ticksToLive>s.steps+32?c.getActiveBodyparts(CARRY)*CARRY_CAPACITY:0),0)
  const base=s.steps+s.cost+12
  const cycle=Math.round(Math.max(base,Math.min(1.6*base,info.cycles?.[s.id]||0)))
  const ground=dock?.stats.ground??null
  const room=Game.rooms[info.path.at(-1)]
  const contested=!!room?.find(FIND_HOSTILE_CREEPS).some(c=>c.pos.inRangeTo(s.x,s.y,5)&&
    (c.getActiveBodyparts(CARRY)||c.getActiveBodyparts(WORK)))
  // Add at most one truck's load of buffer. Ground stock may be transient.
  const rate=Math.min(info.reserved>0?10:5,work*HARVEST_POWER)
  const goal=Math.ceil(rate*cycle+Math.min(150,(ground||0)*.45)+(contested?45:0))
  return {id:s.id,ground,cycle,capacity,goal,trucks:trucks.length,cargo,work,contested,miners:miners.length}
}

function ordersD(cap,all,healthy){
  if(cap<300||!healthy('c')||!healthy('m'))return
  const orders=[]
  const pairs=Math.min(7,Math.floor(cap/100))
  const car=[...Array(pairs).fill(CARRY),...Array(pairs).fill(MOVE)]
  const dig=cap>=450?[WORK,WORK,WORK,CARRY,MOVE,MOVE]:
    cap>=350?[WORK,WORK,CARRY,MOVE,MOVE]:[WORK,WORK,CARRY,MOVE]
  for(const {source:s,d} of all){
    const add=(priority,role,body)=>orders.push({priority,request:[role,body,s.id]})
    if(!d.miners&&d.cycle<=240) add(d.capacity?0.2:1,'rm',dig)
    if(!d.capacity&&(d.miners||d.ground>=120))add(0,'rc',car)
    else if(d.miners && healthy('u')&&healthy('m')>=3&&healthy('c')>=2){
      const load=d.capacity/Math.max(1,d.goal)
      if(load<1&&d.trucks<7)add(1.1+load-(d.ground>=180 ? .4 : 0),'rc',car)
      if(s.second&&d.miners<2&&d.work<5)add(d.contested?1.15:1.85,'rm',dig)
    }
  }
  return orders.sort((a,b)=>a.priority-b.priority)[0]?.request
}

function unload(c,sp,locals){
  // Prefer an adjacent consumer over chasing the emptiest upgrader through
  // the controller crowd. Reserve the accepted amount for this tick only.
  const m=c.memory,load=c.store[E]
  const list=[sp,...sp.room.find(FIND_MY_STRUCTURES).filter(t=>t.structureType===STRUCTURE_EXTENSION),
    ...locals.filter(w=>w.memory.role==='u'),sp.room.storage].filter(Boolean)
  const options=[]
  for(const t of list){
    const free=t.store.getFreeCapacity(E)-(unload.book[t.id]||0)
    if(free<=0)continue
    const range=c.pos.getRangeTo(t)
    const score=(range<=1?-100:range)-Math.min(free,load)/15-(t===sp?6:0)+(t===sp.room.storage?8:0)
    options.push({t,free,range,score})
  }
  options.sort(by(o=>o.score))
  for(const {t,free,range} of options){
    if(range>1){
      if(walk(c,t.pos)===ERR_NO_PATH)continue
      return
    }
    const amount=Math.min(load,free)
    if(c.transfer(t,E,amount)!==OK)continue
    unload.book[t.id]=(unload.book[t.id]||0)+amount
    m.arrived=load
    if(m.leftAt&&m.dockAt&&m.returnAt&&!m.extra)m.trip=m.dockAt-m.leftAt+Game.time-m.returnAt+6
    return
  }
  walk(c,sp.room.controller.pos,3)
}

function install(modules){
  const patch=(a,b)=>{
    assert.equal(modules.u18remote.split(a).length,2,'V21.D hook drift '+a.slice(0,90))
    modules.u18remote=modules.u18remote.replace(a,()=>b)
  }
  function replaceFn(name,fn){
    const src=modules.u18remote
    const begin=src.indexOf('function '+name+'('),end=src.indexOf('\n}',begin)
    assert(begin>0&&end>begin)
    patch(src.slice(begin,end+2),fn.toString())
  }
  replaceFn('unload',unload)
  replaceFn('choose',ordersD)
  patch('function run(sp, P, crew) {',fleetPlan.toString()+'\nfunction run(sp, P, crew) {\n  unload.book={}')
  patch('  const fleet=lines(info,team)','  const fleet=lines(info,team)\n  status.fleetD=[]')
  patch('  for (const c of units) {\n    const m = c.memory\n    if (c.spawning) continue',`  for(const line of fleet)status.fleetD.push(line.d=fleetPlan(line,info))
  for (const c of units) {
    const m = c.memory
    if (c.spawning) continue`)
  patch('order=choose(sp.room.energyCapacityAvailable,fleet,healthy)','order=ordersD(sp.room.energyCapacityAvailable,fleet,healthy)')
  patch('      if (delta > 0) delete m.leftAt',`      if(old&&delta>0&&m.line&&m.leftAt&&!c.store[E]&&!m.withdrawn){
        const cycles=old.cycles||(old.cycles={}),dt=now-m.leftAt
        cycles[m.line]=cycles[m.line]?0.75*cycles[m.line]+0.25*dt:dt
      }
      if(delta>0&&!c.store[E])delete m.leftAt`)
  // Lock an active operation long enough to pay for the first fleet.
  patch("  let selected=active||options[0]",`  let selected=active||options[0],toll=0,gain=0`)
  patch('    const toll=300+Math.round((active.steps+alternative.steps)*Math.max(2,active.rate))',`    gain=alternative.score-active.score
    toll=Math.round((active.steps+alternative.steps+45)*Math.max(2,active.rate)+
      (active.stalled?300:Math.max(1200,active.net*.52)))`)
  patch("if(now-since<450)reason='cooldown'","if(now-since<1400)reason='cooldown'")
  patch('  return {target,reason,score:selected','  return {target,reason,toll,gain,score:selected')
  patch('Math.min(pressure*3,m.remaining||0,base*0.31)','Math.min(pressure*4,m.remaining||0,base*0.4)')
  // Prefer easy, large piles including those left by a rival miner. Skip
  // tiny adjacent scraps when a full load is reachable at the same source.
  patch('  const pile = take(c.pos)',`  const here=take(c.pos)
  const pile=here&&here.left<Math.min(free,24)&&piles.some(p=>p.left>=Math.min(free,50))?null:here`)
  patch('if (near && ((!src.energy && c.store[E]) || free <= 6))','if ((near && !src.energy && c.store[E] && !piles.some(p=>p.left>=30)) || free<=10)')
  patch('const choices = piles.filter((p) => p.left >= Math.min(free, 30))','const choices = piles.filter((p) => p.left >= Math.min(free, 24))')
  patch('c.pos.inRangeTo(src.pos, 8)','c.pos.inRangeTo(src.pos, 11)')
  // Prevent 1 energy/tick per active pile disappearing to floor decay.
  // Allow final overflow before regeneration when a truck is nearby.
  patch('    if (src.energy) c.harvest(src)',`    const space=c.store.getFreeCapacity(E)
    const yieldNow=Math.min(src.energy,c.getActiveBodyparts(WORK)*HARVEST_POWER)
    if(src.energy&&(space>=yieldNow||!c.store.getCapacity(E)||
      (src.ticksToRegeneration<=12 && team.some(t=>t.memory.role==='rc'&&t.pos.inRangeTo(c,4)))))c.harvest(src)`)
  patch('    collect(c, post, src, m.extra && alternate ? alternate : dock)',`    // Aim at actual loaded miners, including the secondary seat. When
    // there is no ground pile and a miner can hand off, stay in range.
    const miners=team.filter(t=>t.memory.role==='rm'&&t.pos.isNearTo(src)&&t.store[E])
    const donor=miners.sort(by(t=>c.pos.getRangeTo(t)-t.store[E]/25))[0]
    const goal=donor?.pos||post
    if(donor&&c.pos.isNearTo(donor)&&!dock.stats.ground)return
    if(!src.energy&&!donor&&c.store[E]&&!dock.stats.ground){m.returning=true;return}
    collect(c, goal, src, m.extra && alternate ? alternate : dock)`)
  return modules
}
module.exports={install,fleetPlan,ordersD,unload}

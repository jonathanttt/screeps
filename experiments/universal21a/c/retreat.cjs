'use strict'
const assert=require('node:assert/strict')
const forecast=require('../b/escape.cjs').forecast

// Only relax the room-wide veto for an ordinary unboosted melee patrol.
function patrol(units){
  const c=units[0]
  return units.length===1&&c.id&&c.owner?.username&&!['Source Keeper','Invader'].includes(c.owner.username)&&
    c.body?.some(p=>p.type===ATTACK&&p.hits>0)&&
    c.body.every(p=>!p.boost&&[MOVE,ATTACK,CARRY,TOUGH].includes(p.type))
}
function review(dist,weight,moves,eta,margin,approach,delay,wait){
  if(eta==null||!moves)return 'unknown'
  if(dist<=4+delay)return 'near'
  // Do not gamble a slow miner's escape on an attacker remaining idle.
  if(weight>moves&&margin<=3+delay)return 'slow'
  if(approach&&margin<=Math.ceil(weight/moves)*2+5)return 'cutoff'
  if(approach&&dist-1+wait<=6+delay)return 'closing'
}
function monitor(sp,rooms,units,target,open,recall){
  const r=Memory.v13eStatus.retreat={started:0,active:0,working:0,home:0,resumed:0,
    harvest:0,pickup:0,transfer:0,upgrade:0,reason:null,room:null,range:null,eta:null,margin:null}
  const alerts={},home=sp.room.name,now=Game.time
  for(const [name,info] of Object.entries(rooms)){
    const room=Game.rooms[name]
    if(!room)continue
    const foes=room.find(FIND_HOSTILE_CREEPS).filter(c=>!c.body?.length||
      c.body.some(p=>p.hits>0&&![MOVE,CARRY,WORK,TOUGH,CLAIM].includes(p.type)))
    if(!foes.length){delete info.alarm;continue}
    const foe=foes[0],prev=info.alarm
    info.alarm={tick:now,id:foe.id,x:foe.pos.x,y:foe.pos.y}
    alerts[name]={foe,hard:!patrol(foes),last:prev?.id===foe.id&&prev.tick===now-1?prev:null}
  }
  const wait=c=>Math.ceil(c.fatigue/Math.max(1,2*c.getActiveBodyparts(MOVE)))
  for(const c of units){
    const m=c.memory
    if(c.spawning||m.role==='scout')continue
    const local=c.room.name===home,alert=alerts[m.target],info=rooms[m.target]
    const reason=recall?'recall':info?.blocked?'blocked':m.target!==target?'switch':null
    let stop=reason,range=null,eta=null,margin=null
    if(!stop&&info?.alarm){
      if(local)stop='hold'
      else if(!alert||alert.hard||c.room.name!==m.target||m.role==='rv')stop='unknown'
      else if(!m.cDuty){
        const {foe,last}=alert
        range=c.pos.getRangeTo(foe)
        const delay=wait(c),enemy=wait(foe)
        const a=forecast(c,sp.room,foe,last,delay,enemy)
        eta=a.retreatEta; margin=a.margin
        const approach=a.cutoff||last&&range<Math.max(Math.abs(c.pos.x-last.x),Math.abs(c.pos.y-last.y))
        stop=review(range,a.weight,a.moves,eta,margin,approach,delay,enemy)
        if(!stop)r.working++
      }
    }
    if(!stop&&m.cDuty&&local&&open&&!c.store[E]){
      delete m.cDuty;delete m.cReason;delete m.withdrawn;delete m.returning;delete m.gate;delete m._move
      r.resumed++
    }
    if(!stop&&!m.cDuty)continue
    if(!m.cDuty){
      delete m._move; delete m.gate;delete m.returning
      m.cReason=stop
      if(!local){
        r.started++
        if(!r.reason)Object.assign(r,{reason:stop,room:c.room.name,range,eta,margin})
      }
    }
    m.withdrawn=true
    if(!local){m.cDuty='evacuate';r.active++}
    else if(m.cDuty==='evacuate'&&c.store[E]||m.cDuty==='unload'&&c.store[E])m.cDuty='unload'
    else {m.cDuty='park';r.home++}
  }
  return r
}

// Use a spare harvesting seat or gather energy for the upgrader cluster.
// Park outside all known loading squares, controller stations and exits.
function support(c,sp,locals,r,book){
  const room=sp.room,m=c.memory,p=c.pos,ctrl=room.controller
  const work=c.getActiveBodyparts(WORK),carry=c.getActiveBodyparts(CARRY)
  const near=t=>p.getRangeTo(t)
  const key=(x,y)=>x+y*50
  if(!book.blocked){
    book.sources=room.find(FIND_SOURCES)
    book.terrain=room.getTerrain()
    book.blocked=new Set(Memory.v13e.cDocks||[])
    for(const a of room.find(FIND_STRUCTURES).filter(obstacle).concat(ctrl,book.sources))book.blocked.add(key(a.pos.x,a.pos.y))
    book.busy=new Set(room.find(FIND_CREEPS).map(t=>key(t.pos.x,t.pos.y)))
    book.piles=room.find(FIND_DROPPED_RESOURCES).filter(t=>t.resourceType===E&&t.amount>=20&&book.sources.some(s=>s.pos.inRangeTo(t,2)))
  }
  const free=(x,y)=>x>1&&y>1&&x<48&&y<48&&!book.blocked.has(key(x,y))&&
    (p.x===x&&p.y===y||!book.busy.has(key(x,y)))&&!(book.terrain.get(x,y)&TERRAIN_MASK_WALL)
  const travel=(t,range)=>{walk(c,t.pos||t,range)}
  if(c.store[E]){
    if(work){
      m.cDuty='upgrade'
      if(near(ctrl)>3)travel(ctrl,3)
      else if(c.upgradeController(ctrl)===OK)r.upgrade++
    }else{
      const to=[sp,...room.find(FIND_MY_STRUCTURES).filter(o=>o.structureType===STRUCTURE_EXTENSION),
        ...locals.filter(o=>o.memory.role==='u'),room.storage].filter(o=>o?.store?.getFreeCapacity(E)>0)
      if(to.length){
        m.cDuty='supply'
        const t=to.sort((a,b)=>near(a)-near(b))[0]
        if(near(t)>1)travel(t,1)
        else if(c.transfer(t,E)===OK)r.transfer++
      }else if(c.drop(E)===OK)m.cDuty='park'
    }
    if(!book.blocked.has(key(p.x,p.y))||c.fatigue)return
  }else if(work){
    const posts=[]
    for(const s of book.sources){
      if(!s.energy)continue
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        const x=s.pos.x+dx,y=s.pos.y+dy
        if(free(x,y))posts.push({s,pos:new RoomPosition(x,y,room.name)})
      }
    }
    const seat=posts.sort((a,b)=>near(a.pos)-near(b.pos))[0]
    if(seat){
      book.blocked.add(key(seat.pos.x,seat.pos.y))
      m.cDuty='harvest'
      if(!near(seat.pos)){if(c.harvest(seat.s)===OK)r.harvest++}
      else travel(seat.pos,0)
      return
    }
  }else if(carry&&book.piles.length){
    const pile=book.piles.sort((a,b)=>near(a)-near(b)).shift()
    m.cDuty='pickup'
    if(near(pile)>1)travel(pile,1)
    else if(c.pickup(pile)===OK)r.pickup++
    if(!book.blocked.has(key(p.x,p.y)))return
  }
  if(m.cDuty!=='park'&&!book.blocked.has(key(p.x,p.y)))return
  for(let d=0;d<9;d++)for(let dx=-d;dx<=d;dx++)for(let dy=-d;dy<=d;dy++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==d)continue
    const x=p.x+dx,y=p.y+dy
    if(!free(x,y))continue
    const z=new RoomPosition(x,y,room.name)
    if(z.inRangeTo(sp,2)||z.inRangeTo(ctrl,3)||book.sources.some(s=>z.inRangeTo(s,2)))continue
    book.blocked.add(key(x,y))
    if(d)travel(z,0)
    return
  }
}
function install(modules){
  function edit(name,from,to){
    assert.equal(modules[name].split(from).length,2,'retreat hook drift '+from)
    modules[name]=modules[name].replace(from,()=>to)
  }
  const patch=(a,b)=>edit('u18remote',a,b)
  edit('territory','function risk(room, owner) {',patrol.toString()+'\nfunction risk(room, owner) {')
  edit('territory','  if (!units.length) return','  if (!units.length || patrol(units)) return')
  edit('u18adaptive','  const work = [WORK, WORK, CARRY, MOVE]', '  Memory.v13e.cDocks=Array.from(used)\n  const work = [WORK, WORK, CARRY, MOVE]')
  patch('function run(sp, P, crew) {',[patrol,review,forecast,monitor,support].map(fn=>fn.toString()).join('\n')+'\nfunction run(sp, P, crew) {')
  patch('  const team = units.filter(', '  const retreat=monitor(sp,rooms,units,target,open,recall),book={}\n  const team = units.filter(')
  patch('    if (recall || m.withdrawn) {',`    if(m.cDuty&&m.cDuty!=='evacuate'&&m.cDuty!=='unload'&&!recall){
      support(c,sp,locals,retreat,book)
    } else if (recall || m.withdrawn) {`)
  patch('if(open && target && (Game.rooms[target] || fresh(target)))','if(open && target && !info?.alarm && (Game.rooms[target] || fresh(target)))')
  return modules
}
module.exports={install,patrol,review,monitor,support}

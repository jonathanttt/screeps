'use strict'
// Independently budget a small detachment. Only a sighting of an actual
// resource carrier or worker in an unowned room can open a mission.
function signal(work,load,claim,armed){
  if(armed||(!work&&load<70&&!claim))return 0
  return Math.min(600,load*3)+work*180+claim*360
}
function pick(book,now,assigned,dist){
  let best=null,high=0
  for(const [name,b] of Object.entries(book)){
    if(b.protected||now-b.seen>165||b.until>now||assigned.has(name)||b.guards>1)continue
    const value=b.value+Math.min(300,b.samples*15)-dist(name)*65-2*(now-b.seen)-170*b.guards
    if(value>high){high=value;best=name}
  }
  return best
}
function scout(book,now){
  for(const r of Object.values(Game.rooms)){
    const name=r.name
    if(r.controller?.owner||r.controller?.safeMode){
      if(book[name])book[name].protected=true
      continue
    }
    const enemies=r.find(FIND_HOSTILE_CREEPS)
    let high=0,guards=0,point
    for(const t of enemies){
      const w=t.getActiveBodyparts(WORK),c=t.getActiveBodyparts(CLAIM),e=t.store?.energy||0
      const arms=t.getActiveBodyparts(RANGED_ATTACK)+t.getActiveBodyparts(ATTACK)
      guards+=arms
      const v=signal(w,e,c,arms)
      if(v>high){high=v;point=t}
    }
    if(!high&&!book[name])continue
    const a=book[name]||={first:now,attempts:0,hits:0,samples:0}
    a.guards=guards;a.protected=false
    if(high){
      if(now-a.seen>120)a.samples=0
      a.seen=now;a.samples++;a.value=high;a.x=point.pos.x;a.y=point.pos.y
    }
  }
}
function act(c,book,a){
  if(c.spawning)return
  const m=c.memory,target=m.target,b=book[target]
  const now=Game.time
  if(!b||b.protected||now-b.seen>185||now-m.sent>570||!c.getActiveBodyparts(RANGED_ATTACK)){
    delete m.press
    m.block=true
    m.lock=0
    a.released++
    return
  }
  if(c.room.name!==target){
    c.moveTo(new RoomPosition(b.x,b.y,target),{range:2,reusePath:7,maxOps:5800,
      costCallback:(name,grid)=>Game.rooms[name]?.controller?.owner&&name!==c.room.name?false:grid})
    return
  }
  a.inside++
  b.entry??=now
  const range=t=>c.pos.getRangeTo(t)
  const enemies=c.room.find(FIND_HOSTILE_CREEPS)
  const valued=enemies.map(t=>{
    const ranged=t.getActiveBodyparts(RANGED_ATTACK),melee=t.getActiveBodyparts(ATTACK)
    const v=signal(t.getActiveBodyparts(WORK),t.store?.energy||0,t.getActiveBodyparts(CLAIM),ranged+melee)
    return {t,melee,r:range(t),v:v||ranged*150+melee*90}
  }).filter(x=>x.v>0)
  const priority=o=>o.v+(o.t.hits<=10?700:0)-o.r*25
  valued.sort((x,y)=>priority(y)-priority(x))
  const shot=valued.find(o=>o.r<=3)?.t
  if(shot&&c.rangedAttack(shot)===OK){
    b.hits++;a.shots++
    if(shot.getActiveBodyparts(WORK))a.miners++
    if(shot.store?.energy)a.loaded++
  }
  const near=valued.filter(o=>o.melee&&o.r<=2)
  if(near.length){
    const step=PathFinder.search(c.pos,near.map(o=>({pos:o.t.pos,range:3})),{flee:true,maxRooms:1,maxOps:150}).path[0]
    if(step&&step.x>0&&step.y>0&&step.x<49&&step.y<49){c.move(c.pos.getDirectionTo(step));return}
  }
  const goal=valued[0]?.t.pos||new RoomPosition(b.x,b.y,target)
  if(range(goal)>2)c.moveTo(goal,{maxRooms:1,range:2,reusePath:2})
}
function run(sp,own,s,before){
  const now=Game.time
  const a=Memory.press||={book:{},shots:0,spent:0,inside:0,released:0,last:-200,miners:0,loaded:0}
  const book=a.book
  scout(book,now)
  const units=own.filter(c=>c.memory.press)
  for(const c of units)act(c,book,a)
  if(units.length>=2||now-a.last<140||sp.spawning||sp.room.energyAvailable<200||
    !before.ok||before.wartime?.pause||before.risk?.power>0||s.j.due||s.j.floor||s.j.work<6)return
  if(own.filter(c=>c.memory.role==='c'&&!c.spawning&&c.ticksToLive>80).length<2)return
  const target=pick(book,now,new Set(units.map(c=>c.memory.target)),n=>Game.map.getRoomLinearDistance(sp.room.name,n))
  if(!target)return
  const name='cut-'+now
  const memory={role:'intercept',v21i:'raid',press:true,target,sent:now}
  if(sp.spawnCreep([MOVE,RANGED_ATTACK],name,{memory})!==OK)return
  const b=book[target]
  b.until=now+(b.attempts&&!b.hits?650:290)
  b.attempts++
  a.spent+=200
  a.last=now
  s.orders.push({tick:now,name,role:'intercept',tag:'raid',cost:200,target,victim:null})
  Memory.v13e.lastSpawn=now
}
module.exports={run,signal,pick}

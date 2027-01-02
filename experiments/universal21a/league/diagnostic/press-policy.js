'use strict'
// This laboratory policy only learns about other colonies through Game.rooms.
function discover(book,rooms,now){
  for(const r of Object.values(rooms)){
    const ctl=r.controller
    if(!ctl?.owner||ctl.my){delete book[r.name];continue}
    const intel=book[r.name]||={first:now,ordered:-1000,attempts:0,hits:0}
    intel.seen=now
    intel.level=ctl.level
    intel.protected=ctl.safeMode>0||r.find(FIND_HOSTILE_STRUCTURES).some(s=>s.structureType===STRUCTURE_TOWER)
    intel.workers=r.find(FIND_HOSTILE_CREEPS).filter(c=>c.getActiveBodyparts(WORK)).length
  }
}
function pick(book,now,occupied,dist){
  return Object.keys(book).filter(name=>{
    const b=book[name]
    return !b.protected&&!occupied.has(name)&&now-b.seen<1000&&
      now-b.ordered>=(b.hits?245:460)&&(!b.attempts||b.hits||b.attempts<2)
  }).sort((a,b)=>{
    const priority=n=>book[n].level*3+Math.min(8,book[n].workers)-dist(n)*2-(book[n].attempts?4:0)
    return priority(b)-priority(a)||a.localeCompare(b)
  })[0]
}
function act(c,book,a){
  if(c.spawning)return
  const target=c.memory.target,record=book[target]
  if(!record||record.protected){
    // Release the fighter to ordinary cover duties on its next tick.
    delete c.memory.press
    c.memory.block=true
    c.memory.lock=0
    a.released++
    return
  }
  if(c.room.name!==target){
    c.moveTo(new RoomPosition(25,25,target),{range:19,maxOps:6600,reusePath:10})
    return
  }
  a.inside++
  record.entry??=Game.time
  const range=t=>c.pos.getRangeTo(t)
  const parts=(t,k)=>t.getActiveBodyparts(k)
  const enemies=c.room.find(FIND_HOSTILE_CREEPS).filter(x=>!x.spawning)
  const value=t=>parts(t,WORK)*100+parts(t,CARRY)*14+parts(t,CLAIM)*160+
    parts(t,HEAL)*150+parts(t,ATTACK)*65+parts(t,RANGED_ATTACK)*90+
    (t.store?.energy||0)+Math.min(200,t.hitsMax-t.hits)
  const priority=t=>value(t)-range(t)*35
  const victims=enemies.filter(t=>value(t)).sort((x,y)=>priority(y)-priority(x))
  const shot=victims.find(t=>range(t)<=3)
  if(shot&&c.rangedAttack(shot)===OK){record.hits++;a.shots++}
  const close=enemies.filter(t=>parts(t,ATTACK)&&range(t)<=2)
  if(close.length){
    const step=PathFinder.search(c.pos,close.map(t=>({pos:t.pos,range:3})),{flee:true,maxRooms:1,maxOps:125}).path[0]
    if(step&&step.x>0&&step.x<49&&step.y>0&&step.y<49){c.move(c.pos.getDirectionTo(step));return}
  }
  const prey=victims[0]||c.pos.findClosestByRange(FIND_HOSTILE_SPAWNS)
  if(!shot&&prey?.structureType&&range(prey)<=3)c.rangedAttack(prey)
  if(prey&&range(prey)>2)c.moveTo(prey,{maxRooms:1,range:2,reusePath:3})
}
function run(sp,own,s,before){
  const now=Game.time
  const a=Memory.press||={book:{},shots:0,spent:0,inside:0,released:0,last:-200}
  const book=a.book
  discover(book,Game.rooms,now)
  const units=own.filter(c=>c.memory.press)
  for(const c of units)act(c,book,a)
  if(units.length>=3||now-a.last<95||sp.spawning||sp.room.energyAvailable<200||
    !before.ok||before.wartime?.pause||before.risk?.power>0||s.j.due||s.j.floor||s.j.work<6)return
  if(own.filter(c=>c.memory.role==='c'&&!c.spawning&&c.ticksToLive>80).length<2)return
  const target=pick(book,now,new Set(units.map(c=>c.memory.target)),n=>Game.map.getRoomLinearDistance(sp.room.name,n))
  if(!target)return
  const name='press-'+now
  const memory={role:'intercept',v21i:'raid',press:true,target}
  if(sp.spawnCreep([MOVE,RANGED_ATTACK],name,{memory})!==OK)return
  a.last=book[target].ordered=now
  book[target].attempts++
  a.spent+=200
  s.orders.push({tick:now,name,role:'intercept',tag:'raid',cost:200,target,victim:null})
  Memory.v13e.lastSpawn=now
}
module.exports={run,pick,discover}

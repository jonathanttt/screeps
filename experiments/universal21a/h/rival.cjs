'use strict'
const assert=require('node:assert/strict'),base=require('./match.cjs')
// Two identically priced orders per wave. Alternate first service. Hunters
// see only the room they patrol, never our observer's data or enemy memory.
function deploy(targets,bases){
 const now=Game.time,sp=Object.values(Game.spawns)[0]
 if(now<4000||!sp)return
 const wave=Math.floor((now-4000)/1600)
 const ctl=Memory.duel||(Memory.duel={orders:[],wave:-1})
 if(ctl.wave!==wave){ctl.wave=wave;ctl.next=0}
 if(ctl.next<2&&!sp.spawning&&sp.room.energyAvailable>=390){
   const dest=(wave+ctl.next)%2,name='chase'+wave+'_'+dest
   const body=[MOVE,MOVE,MOVE,ATTACK,ATTACK,ATTACK]
   if(sp.spawnCreep(body,name,{memory:{role:'raider',dest,index:wave,until:0}})===OK){
     ctl.orders.push({wave,dest,tick:now})
     ctl.next++
     Memory.v13e.lastSpawn=now
   }
 }
 for(const c of Object.values(Game.creeps)){
   if(c.spawning||c.memory.role!=='raider')continue
   const m=c.memory,p=c.pos,room=c.room,{victim,places}=targets[m.dest]
   if(places.includes(room.name)){
     const t=p.findClosestByRange(room.find(FIND_HOSTILE_CREEPS).filter(t=>
       t.owner.username===victim&&(t.getActiveBodyparts(WORK)||t.getActiveBodyparts(CARRY))))
     if(t){
       m.until=0
       if(p.isNearTo(t))c.attack(t)
       else c.moveTo(t,{range:1,maxRooms:1,reusePath:1})
       continue
     }
   }
   const dest=places[m.index%places.length]
   if(room.name===dest){
     if(!m.until)m.until=now+65
     if(now>m.until){m.until=0;m.index++;continue}
     const src=p.findClosestByRange(room.find(FIND_SOURCES))
     if(src)c.moveTo(src,{range:2,maxRooms:1,reusePath:5})
   }else{
     m.until=0
     c.moveTo(new RoomPosition(25,25,dest),{range:20,reusePath:5,roomCallback:r=>bases.includes(r)&&r!==sp.room.name?false:undefined})
   }
 }
}
function match(seed,i,v){
 assert(['A2','A8'].includes(v))
 const r=base.match(seed,i,'H'+v[1])
 const home=r.players.map(p=>p.room),names=r.world.rooms
 const j=r.players.findIndex(p=>p.version==='V18.C'),m=r.modules[j]
 const targets=[r.candidate,r.players.findIndex(p=>p.version==='V10')].map(id=>({
   victim:['West','East','North'][id],
   places:base.adjacent(home[id]).filter(h=>!home.includes(h)).map(h=>names[h])
 }))
 assert(targets.every(t=>t.places.length))
 const hook="    const colony = require('colony')"
 assert.equal(m.main.split(hook).length,2)
 m.main=m.main.replace(hook,()=>`    ;(${deploy.toString()})(${JSON.stringify(targets)},${JSON.stringify(home.map(x=>names[x]))})\n${hook}`)
 r.players[j].hash=require('node:crypto').createHash('sha256').update(JSON.stringify(m)).digest('hex')
 r.pressure=true
 r.targets=targets
 return r
}
module.exports={match,deploy}

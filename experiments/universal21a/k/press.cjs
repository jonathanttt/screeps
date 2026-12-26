'use strict'
// Local tournament only. Each opponent's initial home is public in this
// scenario. Body counts, active towers and safe mode require actual sight.
const base=require('./challenger.cjs')
const assert=require('node:assert/strict')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function campaign(sp,homes,s,own){
 const now=Game.time
 const opponents=homes.filter(x=>x!==sp.room.name)
 const log=Memory.press||(Memory.press={})
 const squads=own.filter(c=>c.memory.press)
 const army=c=>c.getActiveBodyparts(ATTACK)+c.getActiveBodyparts(RANGED_ATTACK)
 const economic=c=>!c.spawning&&(c.getActiveBodyparts(WORK)||c.getActiveBodyparts(CARRY))
 const bids=[]
 for(const name of opponents){
   const m=log[name]||(log[name]={seen:-9999,blocked:0,traffic:0})
   const team=squads.filter(c=>c.memory.target===name)
   const room=Game.rooms[name]
   if(room){
     const foes=room.find(FIND_HOSTILE_CREEPS)
     const towers=room.find(FIND_HOSTILE_STRUCTURES).filter(x=>x.structureType===STRUCTURE_TOWER&&x.store[RESOURCE_ENERGY]>=10&&x.isActive())
     m.seen=now
     m.traffic=foes.filter(economic).length
     m.blocked=room.controller?.safeMode?now+room.controller.safeMode:towers.length||foes.some(army)?now+220:0
   }
   if(m.blocked>now)continue
   const alive=team.filter(c=>c.spawning||c.ticksToLive>160)
   const troops=alive.filter(c=>c.memory.role==='strike').length
   if(!team.length&&now-m.seen>200)bids.push({name,tag:'recon',score:500+Math.min(500,now-m.seen)})
   else if(now-m.seen<200&&m.traffic>0&&troops<(m.traffic>=10?2:1))
     bids.push({name,tag:'raid',score:100+m.traffic-50*troops})
 }
 for(const c of squads){
   if(c.spawning)continue
   const name=c.memory.target,m=log[name],p=c.pos
   if(!m)continue
   const dest=m.blocked>now?sp.room.name:name
   if(p.roomName!==dest){
     c.moveTo(new RoomPosition(25,25,dest),{range:19,reusePath:12,maxOps:6000})
     continue
   }
   if(dest!==name)continue
   const room=c.room
   if(c.memory.role!=='strike'){
     if(p.x<2||p.y<2||p.x>47||p.y>47)c.moveTo(new RoomPosition(25,25,name),{range:16})
     continue
   }
   const list=room.find(FIND_HOSTILE_CREEPS).filter(economic)
   const spawn=room.find(FIND_HOSTILE_STRUCTURES).find(o=>o.structureType===STRUCTURE_SPAWN)
   // First hit any adjacent economic creep. Hunt stationary WORK before
   // moving cargo; wait by the spawn if the worker pool is empty.
   const rank=t=>p.getRangeTo(t)-Math.min(5,t.getActiveBodyparts(WORK))
   const hit=list.filter(t=>p.isNearTo(t)).sort((a,b)=>a.hits-b.hits)[0]
   if(hit)c.attack(hit)
   const target=hit||list.sort((a,b)=>rank(a)-rank(b))[0]||spawn
   if(target&&!p.isNearTo(target))c.moveTo(target,{range:1,reusePath:2,maxRooms:1})
 }
 s.press=log
 if(sp.spawning||!bids.length||now<240||s.j.due||s.j.floor)return
 const b=bids.sort((a,b)=>b.score-a.score)[0]
 const raid=b.tag==='raid'
 const units=own.filter(c=>!c.memory.remote&&c.room.name===sp.room.name&&!c.spawning)
 if(!['m','c'].every(role=>units.some(c=>c.memory.role===role)))return
 const body=raid?[MOVE,ATTACK,MOVE,ATTACK]:[MOVE]
 const cost=raid?260:50
 const role=raid?'strike':'recon',name='press-'+now
 if(sp.room.energyAvailable<cost)return
 const memory={role,press:true,v21i:b.tag,target:b.name}
 if(sp.spawnCreep(body,name,{memory})!==OK)return
 s.orders.push({tick:now,name,role,tag:b.tag,cost,target:b.name,victim:null})
 s.reason=b.tag
 Memory.v13e.lastSpawn=now
}
function match(seed,i,v){
 assert.equal(v,'Press')
 const r=base.match(seed,i,'Kplus'),m=r.modules[r.candidate]
 const hook=' const scout=live'
 assert.equal(m.iCampaign.split(hook).length,2)
 m.press="'use strict'\nmodule.exports=("+campaign.toString()+")"
 m.iCampaign=m.iCampaign.slice(0,m.iCampaign.indexOf(hook))+" require('press')(sp,homes,s,own)\n})"
 r.players[r.candidate].hash=hash(m)
 return r
}
module.exports={...base,match,campaign}

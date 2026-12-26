'use strict'
const base=require('./lean.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
const assert=require('node:assert/strict')
// Same rules on each approach to a rival base. Only freshly observed rooms
// can refresh the census. Spend on independent crews only when traffic pays.
function campaign(sp,homes,places,s,own){
 const now=Game.time
 const log=Memory.block||(Memory.block={})
 const team=own.filter(c=>c.memory.block)
 const armed=c=>c.getActiveBodyparts(ATTACK)||c.getActiveBodyparts(RANGED_ATTACK)
 const value=c=>c.getActiveBodyparts(WORK)*140+c.getActiveBodyparts(CARRY)*30+(c.store.energy||0)
 const bids=[]
 const seen={}
 const rank=(a,b)=>b.score-a.score
 for(const name of places){
   const m=log[name]||(log[name]={seen:-500,score:0,traffic:0,stamp:-500})
   const room=Game.rooms[name]
   if(room){
     const foes=seen[name]=room.find(FIND_HOSTILE_CREEPS)
     const score=foes.reduce((n,x)=>n+value(x),0)
     if(score>0){
       m.stamp=now
       m.traffic=Math.round(.7*m.traffic+.3*score)
     }
     m.seen=now
     m.power=foes.reduce((n,x)=>n+(armed(x)||0),0)
   }
   const crew=team.filter(c=>c.memory.target===name&&c.memory.role==='intercept'&&(c.spawning||c.ticksToLive>115))
   const watch=name===Memory.v13eStatus?.remote?.target
   const danger=watch&&now-m.seen<80&&m.power
   m.score=Math.max(0,m.traffic-(now-m.stamp)*2)+(danger?900:0)
   if(!crew.length&&(m.score>100||now-m.stamp<60))bids.push({name,score:m.score,tag:danger?'escort':'raid'})
 }
 const travel=(c,name)=>{
   if(c.room.name===name&&c.pos.x>0&&c.pos.x<49&&c.pos.y>0&&c.pos.y<49)return false
   c.moveTo(new RoomPosition(25,25,name),{range:19,reusePath:12,maxOps:7000,
     costCallback:(r,costs)=>{if(homes.includes(r)&&r!==sp.room.name)for(let x=0;x<50;x++){
       costs.set(0,x,255);costs.set(49,x,255);costs.set(x,0,255);costs.set(x,49,255)
     }return costs}})
   return true
 }
 for(const c of team){
   if(c.spawning)continue
   const m=c.memory
   if(m.role==='recon'){
     if(now-log[m.target].seen<10||now>=m.until){
       const other=team.filter(q=>q!==c&&q.memory.role==='recon').map(q=>q.memory.target)
       m.target=places.slice().sort((a,b)=>(log[a].seen+1000*other.includes(a))-(log[b].seen+1000*other.includes(b)))[0]
       m.until=now+220
     }
     travel(c,m.target)
     continue
   }
   if(c.room.name===m.target&&now-log[m.target].stamp>100&&log[m.target].score===0&&bids.length){
      m.target=bids.sort(rank).shift().name
   }
   if(travel(c,m.target))continue
   const foes=seen[m.target]||[]
   const dist=x=>c.pos.getRangeTo(x)
   const melee=foes.filter(armed).sort((a,b)=>dist(a)-dist(b))[0]
   const list=foes.filter(x=>value(x)>0).sort((a,b)=>
     dist(a)-dist(b)-Math.min(6,a.getActiveBodyparts(WORK))+Math.min(6,b.getActiveBodyparts(WORK)))
   const target=melee&&dist(melee)<=6?melee:list[0]||melee
   const shot=foes.filter(x=>dist(x)<=3&&(armed(x)||value(x)>0)).sort((a,b)=>Number(!!armed(b))-Number(!!armed(a))||b.store.energy-a.store.energy)[0]
   if(shot)c.rangedAttack(shot)
   if(melee&&dist(melee)<=2){
     const t=PathFinder.search(c.pos,[{pos:melee.pos,range:3}],{flee:true,maxRooms:1,maxOps:100,swampCost:10})
     if(t.path.length)c.move(c.pos.getDirectionTo(t.path[0]))
   }else if(target&&dist(target)>3)c.moveTo(target,{range:2,maxRooms:1,reusePath:2})
   else if(!target){
     const src=c.pos.findClosestByRange(FIND_SOURCES)
     if(src&&dist(src)>3)c.moveTo(src,{range:3,maxRooms:1,reusePath:5})
   }
 }
 if(now<240||sp.spawning||s.j.due||s.j.floor)return
 const locals=own.filter(c=>!c.memory.remote&&c.room.name===sp.room.name&&!c.spawning)
 if(!['m','c'].every(role=>locals.some(c=>c.memory.role===role)))return
 const count=team.filter(c=>c.memory.role==='intercept').length
 let b=count<4?bids.sort(rank)[0]:null
 if(!b&&team.filter(c=>c.memory.role==='recon').length<2){
   b={tag:'recon',name:places.slice().sort((a,b)=>log[a].seen-log[b].seen)[0]}
 }
 if(!b)return
 const recon=b.tag==='recon'
 const pairs=sp.room.energyCapacityAvailable>=400?2:1
 const body=recon?[MOVE]:[...Array(pairs).fill(MOVE),...Array(pairs).fill(RANGED_ATTACK)]
 const cost=recon?50:200*pairs
 require('leanBank').bid(cost)
 if(sp.room.energyAvailable<cost)return
 const name='screen-'+now,role=recon?'recon':'intercept'
 const memory={role,block:true,target:b.name,v21i:b.tag,until:now+220}
 if(sp.spawnCreep(body,name,{memory})!==OK)return
 s.orders.push({tick:now,name,role,tag:b.tag,cost,target:b.name,victim:null})
 s.reason=b.tag
 Memory.v13e.lastSpawn=now
}
function match(seed,i,v){
 assert.equal(v,'Block')
 const r=base.match(seed,i,'Lean'),m=r.modules[r.candidate]
 const hook=' const scout=live'
 assert.equal(m.iCampaign.split(hook).length,2)
 m.block="'use strict'\nmodule.exports=("+campaign.toString()+")"
 m.iCampaign=m.iCampaign.slice(0,m.iCampaign.indexOf(hook))+" require('block')(sp,homes,places,s,own)\n})"
 r.players[r.candidate].hash=hash(m)
 return r
}
module.exports={...base,match,campaign}

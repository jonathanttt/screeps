'use strict'
const assert=require('node:assert/strict')

// The arena passes no target list. Keep the old five-argument campaign hook.
function campaign(sp,_homes,_places,s,own,counter){
 const now=Game.time,home=sp.room.name
 const book=Memory.counterRooms||(Memory.counterRooms={})
 const grudges=Memory.nAggressors||(Memory.nAggressors={})
 const remote=Memory.v13eStatus?.remote||{},watch=remote.target||null
 const active=new Set([watch,...(remote.activeN||[])])
 const status=s.counter={watch,priority:null,mode:'wait',shots:0,protected:0,retasks:0,retreats:0,
   retaliation:false,retaliatoryShots:0,signals:0}
 const team=own.filter(c=>c.memory.block)
 const scouts=team.filter(c=>c.memory.role==='recon')
 const force=team.filter(c=>c.memory.role==='intercept')
 const part=(c,p)=>c.getActiveBodyparts(p)
 const power=c=>part(c,RANGED_ATTACK)+2*part(c,ATTACK)
 const worth=c=>part(c,WORK)*140+part(c,CARRY)*26+(c.store?.energy||0)+part(c,CLAIM)*270
 const owner=c=>'user-'+(c.owner?.username||'')
 const isRival=id=>counter&&id&&grudges[id]>=now
 const exits=n=>Object.values(Game.map.describeExits(n)||{})
 const neighbors=exits(home)
 const learn=n=>{
   if(n&&n!==home&&!book[n])book[n]={seen:-10000,risk:-10000,trade:-10000,traffic:0,enemy:0,closed:false}
 }
 neighbors.forEach(learn)
 const visible={}
 for(const room of Object.values(Game.rooms)){
   const name=room.name
   if(name===home)continue
   learn(name)
   const a=book[name]
   a.seen=now
   a.closed=!!(room.controller?.owner||room.controller?.safeMode)
   if(a.closed)continue
   exits(name).forEach(learn)
   const clients=own.filter(c=>!c.spawning&&c.memory.remote&&c.room.name===name&&['rm','rc'].includes(c.memory.role))
   const enemies=room.find(FIND_HOSTILE_CREEPS).filter(c=>!c.spawning)
   const covered=active.has(name)||clients.length>0
   visible[name]={clients,enemies}
   let threat=0,total=0,top=0,trader=null
   for(const x of enemies){
     const arms=power(x),cargo=worth(x)
     if(arms>0){
       threat+=arms
       // A weapon within interception range of our workers, or a direct
       // challenge to the escort on their active route, triggers a response.
       if(clients.some(c=>c.pos.getRangeTo(x)<=5)||
          (covered&&force.some(c=>!c.spawning&&c.room.name===name&&c.pos.getRangeTo(x)<=3))){
         grudges[owner(x)]=now+450
         status.signals++
       }
     }
     total+=cargo
     if(cargo>top){top=cargo;trader=owner(x)}
   }
   if(threat){a.risk=now;a.enemy=threat}
   if(total){a.trade=now;a.traffic=total;a.trader=trader}
 }
 const bids=[]
 const names=Object.keys(book).filter(n=>!book[n].closed)
 for(const name of names){
   const a=book[name]
   if(a.seen<0)continue // only an unarmed scout may explore it
   const clients=visible[name]?.clients||[]
   const assets=clients.reduce((sum,c)=>sum+worth(c),0)
   const exposed=active.has(name)||clients.length>0
   const armed=now-a.risk<105?a.enemy:0
   const traffic=now-a.trade<145?Math.max(0,a.traffic-(now-a.trade)*5):0
   const retaliate=!!(traffic&&isRival(a.trader))
   const danger=exposed&&armed>0
   const tag=exposed?'escort':'raid'
   // Defend actual income first. Spend a second body only on a contested
   // route. Counter can also respond on another observed route of the raider.
   const need=danger?Math.min(6,armed+1):retaliate?3:
     traffic>=(counter?120:245)||assets>230?1:0
   if(!need)continue
   const units=force.filter(c=>c.memory.target===name&&(c.spawning||c.ticksToLive>85))
   const assigned=units.reduce((sum,c)=>sum+part(c,RANGED_ATTACK),0)
   if(need<=assigned||units.length>=2)continue
   const score=(danger?5200:0)+(exposed?900:0)+Math.min(1800,assets)+Math.min(2100,traffic)
     +(retaliate?2600:0)-(neighbors.includes(name)?0:100)
   bids.push({name,tag,danger,retaliate,score})
 }
 bids.sort((a,b)=>b.score-a.score)
 function survey(self){
   const others=new Set(scouts.filter(c=>c!==self).map(c=>c.memory.target))
   const score=n=>book[n].seen+Number(others.has(n))*20000-
     Number(neighbors.includes(n))*70-Number(active.has(n))*35
   return names.filter(n=>!Game.rooms[n]).sort((a,b)=>score(a)-score(b))[0]
 }
 function travel(c,name){
   if(!name)return true
   if(c.room.name===name&&c.pos.x>0&&c.pos.x<49&&c.pos.y>0&&c.pos.y<49)return false
   c.moveTo(new RoomPosition(25,25,name),{range:19,reusePath:8,maxOps:7000,costCallback:(r,matrix)=>{
     if(book[r]?.closed&&c.room.name!==r){
       for(let i=0;i<50;i++){
         matrix.set(0,i,255);matrix.set(49,i,255);matrix.set(i,0,255);matrix.set(i,49,255)
       }
     }
     return matrix
   }})
   return true
 }
 for(const c of scouts){
   if(c.spawning)continue
   const m=c.memory
   if(!book[m.target]||book[m.target].closed||now>=m.until||Game.rooms[m.target]){
     m.target=survey(c)||home
     m.until=now+165
   }
   travel(c,m.target)
 }
 for(const c of force){
   if(c.spawning||!part(c,RANGED_ATTACK))continue
   const m=c.memory,old=book[m.target]
   const engaged=old&&!old.closed&&(now-old.risk<40||now-old.trade<45)
   const redirect=bids.findIndex(b=>b.name!==m.target&&
      (!old||old.closed||b.danger||b.retaliate||(!active.has(m.target)&&now-old.trade>100)))
   if(!engaged&&redirect>=0&&(!old||old.closed||!(m.lock>now))){
     m.target=bids.splice(redirect,1)[0].name
     m.lock=now+105;status.retasks++
   }
   if(!book[m.target]||book[m.target].closed){travel(c,home);continue}
   if(travel(c,m.target))continue
   const live=visible[m.target]
   if(!live)continue
   const clients=live.clients.slice().sort((a,b)=>worth(b)-worth(a))
   const near=x=>clients.some(q=>q.pos.getRangeTo(x)<=5)
   const range=x=>c.pos.getRangeTo(x)
   const targets=live.enemies.filter(x=>power(x)||worth(x))
   const score=x=>(power(x)?near(x)?6200:2300:0)+Math.min(1400,worth(x))
     +Number(!!isRival(owner(x)))*850-range(x)*80-Math.ceil(x.hits/10)
   targets.sort((a,b)=>score(b)-score(a))
   const shot=targets.find(x=>range(x)<=3)
   if(shot&&c.rangedAttack(shot)===OK){
      status.shots++
      if(isRival(owner(shot))){status.retaliation=true;status.retaliatoryShots++}
   }
   if(clients.some(q=>range(q)<=3))status.protected++
   const melee=targets.filter(x=>part(x,ATTACK)&&range(x)<=2)
   if(melee.length){
     const step=PathFinder.search(c.pos,melee.map(x=>({pos:x.pos,range:3})),
       {maxRooms:1,maxOps:120,flee:true,swampCost:10}).path[0]
     if(step&&step.x>0&&step.y>0&&step.x<49&&step.y<49){
       c.move(c.pos.getDirectionTo(step));status.retreats++
     }
     continue
   }
   const prey=targets[0]
   if(prey&&(!clients.length||range(prey)<=8||near(prey))){
     if(range(prey)>2)c.moveTo(prey,{range:2,maxRooms:1,reusePath:1})
   }else if(clients.length){
     if(range(clients[0])>2)c.moveTo(clients[0],{range:2,reusePath:2,maxRooms:1})
   }else{
     const src=c.pos.findClosestByRange(FIND_SOURCES)
     if(src&&range(src)>3)c.moveTo(src,{range:3,maxRooms:1,reusePath:6})
   }
 }
 const next=force.length<(counter?4:3)?bids[0]:null
 const dest=next?.name||(scouts.length<2?survey():null)
 if(!dest)return
 status.priority=dest
 status.mode=next?.danger?'defend':next?.tag||'survey'
 if(next?.retaliate)status.retaliation=true
 if(now<240||sp.spawning||s.j.due||s.j.floor)return
 const local=own.filter(c=>!c.spawning&&!c.memory.remote&&c.room.name===home)
 if(!['m','c'].every(role=>local.some(c=>c.memory.role===role)))return
 const tag=next?.tag||'recon'
 const count=Math.min(Math.floor(sp.room.energyCapacityAvailable/200),next?.danger||next?.retaliate?3:2)
 const cost=next?count*200:50
 if(cost<=0)return
 if(!counter&&sp.room.controller){
   // Keep the opening solvent. A threatened live convoy has first call
   // on the defense allowance. Fund additional pressure from receipts.
   const opening=sp.room.controller.level<2
   const income=remote.n?.back||0
   const recent=s.orders.filter(o=>now-o.tick<600).reduce((n,o)=>n+o.cost,0)
   const cap=opening?550:Math.min(2500,1650+Math.floor(income*.08))
   const exposed=next?.danger&&visible[dest]?.clients.length
   if(recent+cost>cap+(exposed?600:0))return
   if(next&&!exposed&&opening&&force.length>=2)return
 }
 require('leanBank').bid(cost)
 if(sp.room.energyAvailable<cost)return
 const body=next?[...Array(count).fill(MOVE),...Array(count).fill(RANGED_ATTACK)]:[MOVE]
 const role=next?'intercept':'recon'
 const name=(counter?'reply-':'front-')+now
 const memory={role,block:true,target:dest,v21i:tag,until:now+165,lock:now+65}
 if(sp.spawnCreep(body,name,{memory})!==OK)return
 s.orders.push({tick:now,name,role,tag,cost,target:dest,victim:null})
 s.reason=tag
 Memory.v13e.lastSpawn=now
}
function apply(modules,side){
 assert.equal(typeof modules.block,'string')
 assert(['candidate','counter'].includes(side))
 return {...modules,block:"'use strict'\nmodule.exports=(sp,h,p,s,c)=>("+campaign.toString()+")(sp,h,p,s,c,"+(side==='counter')+")"}
}
module.exports={apply}

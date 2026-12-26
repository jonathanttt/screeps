'use strict'
const assert=require('node:assert/strict')
const base=require('../h/match.cjs'),rival=require('../h/rival.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function gate(src){
 const pair="healthy('m')>=3&&healthy('c')>=2",h="const healthy = (r) => locals.filter"
 assert.equal(src.split(pair).length,2)
 assert.equal(src.split(h).length,2)
 return src.replace(pair,"(healthy('m')>=3||healthy('workGate')>=10)&&healthy('c')>=2")
   .replace(h,"const healthy = (r) => r==='workGate'?locals.reduce((n,c)=>n+(c.memory.role==='m'&&c.ticksToLive>145?c.getActiveBodyparts(WORK):0),0):locals.filter")
}
function match(seed,i,v){
 assert(/^(I[0-4]|P|C)$/.test(v))
 const r=rival.match(seed,i,'A2'),k=r.candidate,m=r.modules[k]
 if(v!=='I0')m.he_u18remote=require('../f/risk.cjs').install({u18remote:m.he_u18remote}).u18remote
 for(const key of ['u18remote','he_u18remote'])m[key]=gate(m[key])
 if(v==='I0'||v==='I1'){
   const hook='    const room=Game.rooms[home]'
   assert.equal(m.main.split(hook).length,2)
   m.main=m.main.replace(hook,"    Memory.v21i={orders:[],reason:'baseline'}\n"+hook)
 }else install(m,r,v)
 r.players[k].hash=hash(m)
 r.remoteHash=hash(base.locked.flatMap(key=>[m[key],m['he_'+key]]))
 return r
}
module.exports={...base,match}

// The only pre-match inputs are the three home names, public player names
// and the candidate neutral rooms next to each home. No enemy route or
// economic data are injected. Recon and guards create their own vision.
function campaign(v,homes,opponents){
 const now=Game.time,sp=Object.values(Game.spawns)[0]
 const s=Memory.v21i||(Memory.v21i={orders:[]})
 const book=Memory.iWatch||(Memory.iWatch={seen:{},samples:[],danger:{}})
 const paired=v==='P'||v==='C',survey=v==='I3'||v==='I4'
 const before=Memory.v13eStatus||{},r=before.remote||{}
 const active=(r.fleetD||[]).filter(l=>l.miners&&l.goal>0)
 const need=active.sort((a,b)=>(a.capacity/a.goal)-(b.capacity/b.goal))[0]
 const own=Object.values(Game.creeps)
 const target=r.target
 const routes=opponents.map(o=>o.places)
 const places=[...new Set(routes.flat())]
 const live=(tag)=>own.filter(c=>c.memory.v21i===tag)
 const hostiles=room=>room.find(FIND_HOSTILE_CREEPS)
 const army=c=>c.getActiveBodyparts(ATTACK)+c.getActiveBodyparts(RANGED_ATTACK)
 const sid=name=>opponents.findIndex(o=>o.victim===name)
 // Count each loaded carrier sighting at most once per 100 ticks and
 // suppress repeats while still tracking the same uninterrupted load.
 if(survey&&now>=1600){
   for(const room of Object.values(Game.rooms)){
     if(homes.includes(room.name))continue
     for(const c of hostiles(room)){
       const n=sid(c.owner.username)
       if(n<0)continue
       if(army(c)>0)book.danger[room.name]={tick:now,victim:c.owner.username}
       if(!routes[n].includes(room.name)||!c.getActiveBodyparts(CARRY)||c.getActiveBodyparts(WORK))continue
       const last=book.seen[c.id],cargo=c.store[RESOURCE_ENERGY]||0
       const add=cargo>0&&(!last||(now-last.paid>=100&&(!last.cargo||now-last.at>1)))
       if(add)book.samples.push({at:now,amount:cargo,n,target:room.name})
       book.seen[c.id]={cargo,at:now,paid:add?now:last?.paid??-1000}
     }
   }
   book.samples=book.samples.filter(x=>now-x.at<600)
   if(now%200===0)for(const [id,a] of Object.entries(book.seen))if(now-a.at>600)delete book.seen[id]
 }
 const options=opponents.flatMap((o,n)=>o.places.map(room=>({
   victim:o.victim,target:room,seen:book.samples.reduce((q,x)=>q+(x.n===n&&x.target===room?x.amount:0),0)
 }))).sort((a,b)=>b.seen-a.seen)
 const best=options[0]
 const danger=book.danger[target]
 const exposed=target&&danger&&now-danger.tick<180
 const support=exposed&&own.some(c=>c.memory.remote&&c.memory.target===target&&
    (c.memory.role==='rc'||c.memory.role==='rm'))
 Object.assign(s,{tick:now,reason:'opening',target:null,victim:null,seen:best.seen,
   threat:exposed?target:null,active:need?r.target:null})
 const scout=live('recon')[0]
 const fighters=own.filter(c=>['raid','escort'].includes(c.memory.v21i))
 // Deploy in neutral rooms only. Never issue a home assault. A raid can
 // search several rooms if the selected resource line has gone elsewhere.
 function approach(c,dest){
   if(c.room.name===dest)return false
   c.moveTo(new RoomPosition(25,25,dest),{range:20,reusePath:5,maxOps:6000,costCallback:(n,costs)=>{
     if(!homes.includes(n)||n===sp.room.name)return
     for(let j=0;j<50;j++){
       costs.set(j,0,255);costs.set(0,j,255);costs.set(j,49,255);costs.set(49,j,255)
     }
     return costs
   }})
   return true
 }
 function patrol(c,list,wait){
   const m=c.memory
   const dest=list[m.index%list.length]
   if(approach(c,dest))return
   if(!m.until)m.until=now+wait
   if(now>=m.until){m.until=0;m.index++;return}
   const source=c.pos.findClosestByRange(c.room.find(FIND_SOURCES))
   if(source&&!c.pos.inRangeTo(source,3))c.moveTo(source,{maxRooms:1,range:3,reusePath:3})
 }
 if(scout&&!scout.spawning)patrol(scout,places,75)
 for(const c of fighters){
   if(c.spawning)continue
   const m=c.memory
   const guard=v==='I4'&&(support||m.v21i==='escort')
   const dest=guard&&target?target:m.target
   if(guard){
     if(approach(c,dest))continue
     const t=c.pos.findClosestByRange(hostiles(c.room).filter(army))
     if(t){
       if(c.pos.isNearTo(t))c.attack(t)
       else c.moveTo(t,{maxRooms:1,reusePath:1,range:1})
       continue
     }
     const ally=c.pos.findClosestByRange(c.room.find(FIND_MY_CREEPS).filter(x=>x.memory.remote))
     if(ally&&!c.pos.inRangeTo(ally,2))c.moveTo(ally,{maxRooms:1,reusePath:2,range:2})
     continue
   }
   const list=routes[sid(m.victim)]
   if(list.includes(c.room.name)){
     const t=c.pos.findClosestByRange(hostiles(c.room).filter(x=>x.owner.username===m.victim&&
       (x.getActiveBodyparts(WORK)||x.getActiveBodyparts(CARRY))))
     if(t){
       if(c.pos.isNearTo(t))c.attack(t)
       else c.moveTo(t,{maxRooms:1,reusePath:1,range:1})
       m.until=0
       continue
     }
   }
   patrol(c,list,65)
 }
 if(!sp||!before.ok||now<1600)return
 if(paired&&s.orders.length){s.reason='paired-done';return}
 let tag='raid',role='raider',victim=opponents[0].victim,dest=routes[0][0]
 const last=s.orders.filter(o=>o.tag!=='recon').at(-1)
 const wave=Math.floor((now-3200)/1600)
 const guard=v==='I4'&&support
 const ready=now>=3200&&now<19950&&(!last||Math.floor((last.tick-3200)/1600)<wave)
 if(paired||v==='I2'){
   if(!ready){s.reason=now<3200?'opening':'wave';return}
   if(paired&&(!need||!target)){s.reason='line';return}
   if(v==='C'){tag='truck';role='rc';dest=target;victim=null}
   else dest=routes[0][wave%routes[0].length]
 }else if(ready&&guard){
   tag='escort';role='escort';dest=target;victim=danger.victim
 }else if(ready&&2*best.seen>=390){
   dest=best.target;victim=best.victim
 }else if(!scout){
   tag='recon';role='recon';victim=null;dest=places[0]
 }else{
   s.reason=ready?'flow':'wave'
   return
 }
 const pairs=tag==='escort'&&sp.room.energyCapacityAvailable>=520?4:3
 const body=tag==='truck'?[CARRY,CARRY,CARRY,CARRY,MOVE,MOVE,MOVE,MOVE]:
   tag==='recon'?[MOVE]:[...Array(pairs).fill(MOVE),...Array(pairs).fill(ATTACK)]
 const cost=body.reduce((q,p)=>q+BODYPART_COST[p],0)
 s.target=dest;s.victim=victim
 if(sp.spawning){s.reason='busy';return}
 if(sp.room.energyAvailable<(paired?400:cost)){s.reason='energy';return}
 const name='v13e-i-'+now
 const memory=tag==='truck'?{role,line:need.id,remote:true,v13e:true,home:sp.room.name,target:dest,v21i:tag}:
   {role,victim,index:tag==='raid'?routes[sid(victim)].indexOf(dest):0,target:dest,v21i:tag}
 const code=sp.spawnCreep(body,name,{memory})
 if(code!==OK){s.reason='rejected';return}
 s.reason=tag
 s.orders.push({tick:now,name,role,tag,cost,target:dest,victim})
 Memory.v13e.lastSpawn=now
 if(tag==='truck'&&Memory.v13e.outposts)Memory.v13e.outposts.spent+=cost
}
function install(m,r,v){
 const j=r.players.findIndex(p=>p.version==='V10'),a=r.players.findIndex(p=>p.version==='V18.C')
 const homes=r.players.map(p=>p.room),names=r.world.rooms
 const opponents=[j,a].map(id=>({victim:['West','East','North'][id],
   places:base.adjacent(homes[id]).filter(h=>!homes.includes(h)).map(h=>names[h])}))
 assert(opponents.every(o=>o.places.length))
 const hook='    const room=Game.rooms[home]'
 assert.equal(m.main.split(hook).length,2)
 m.iCampaign="'use strict'\nmodule.exports=("+campaign.toString()+")"
 m.main=m.main.replace(hook,()=>"    require('iCampaign')("+[v,homes.map(h=>names[h]),opponents].map(x=>JSON.stringify(x)).join(',')+")\n"+hook)
}
module.exports.campaign=campaign

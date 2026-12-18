'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const {config,setOutage}=require('./outage.cjs')

const [variant,id,count,port]=process.argv.slice(2)
const {seed,mode}=require('../v9/cases.cjs').parse(id),kind='v15-'+variant+'-'+id,ticks=Number(count)
assert(Number.isSafeInteger(seed)&&seed>0&&Number.isInteger(ticks)&&ticks>0&&ticks<=100000)
assert(Number.isInteger(+port)&&+port>1024&&+port<65536)
const {world,players:plans,modules}=require('./plan.cjs').prepare(seed,mode,variant)
const outage=config(ticks!==70000)
const cuts=[]
const {rooms,terrain,controllers,coords,exits}=world,homes=[0,8]
const active=[...new Set([...homes,...plans.map(p=>p.target)])]
for(const k of Object.keys(modules[0]))if(k!=='plan')assert.equal(modules[0][k],modules[1][k])
fs.mkdirSync('results/preview',{recursive:true})
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
assert.equal(modules[0].adaptive,modules[1].adaptive)
fs.mkdirSync('../server',{recursive:true})
// The mock driver's initial map cache is shared by both users. Serialize
// sandbox execution so the second user sees the populated map on tick 1.
// Both users' intents are still processed in the same game tick.
const work=fs.mkdtempSync(path.resolve('../server',kind+'-'))
const server=new ScreepsServer({port:+port,path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
process.env.STORAGE_HOST='127.0.0.1'
const start=server.startProcess.bind(server)
server.startProcess=(name,library,env)=>start(name,library,{...env,RUNNER_THREADS:'1',MODFILE:name==='engine_runner'?path.resolve('mods.json'):server.opts.modfile,STORAGE_HOST:'127.0.0.1'})
function fail(e){console.error(kind,work,e);server.stop();process.exit(1)}
server.on('error',fail)
let missed=0
const timer=setInterval(()=>{if(++missed>=19)fail(Error('No progress for 18 active polls'))},10000)
const C=server.constants
async function run(){
 const w=server.world
 await w.reset()
 const {env,pubsub}=server.common.storage
 await env.del(env.keys.ACTIVE_ROOMS)
 for(const [i,name] of rooms.entries()){
   await w.addRoom(name)
   const t=new TerrainMatrix()
   for(let a=0;a<2500;a++)if(terrain[i][a]!=='0') t.set(a%50,Math.floor(a/50),terrain[i][a]==='1'?'wall':'swamp')
   await w.setTerrain(name,t)
   assert.equal(t.serialize(),terrain[i])
   const energy=homes.includes(i)?3000:1500
   for(const [x,y] of coords[i])await w.addRoomObject(name,'source',x,y,{energy,energyCapacity:energy})
   await w.addRoomObject(name,'controller',...controllers[i],{level:0})
   // In the mockup only rooms with a persistent active object keep
   // processing creeps after an inter-room handoff. Include relay rooms.
   if(!plans.some(p=>p.routeRooms.includes(name)))continue
   const ix=terrain[i].lastIndexOf('0',2448)
   await w.addRoomObject(name,'terminalNode',ix%50,Math.floor(ix/50),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
 }

 const players=homes.map((room,i)=>({name:i?'East':'West',room,spawn:plans[i].spawn,
   target:plans[i].target,options:plans[i].options,milestones:{},
   stats:{tick:0,rcl:1,progress:0,harvested:0,upgrades:0,alive:0,bank:300,spent:0,carried:0,
     remoteHarvest:0,mine0:0,mine1:0,returned:0,trips:0,roads:0,extensions:0,stored:0,
     build:0,repair:0,reserveTicks:0,reserveEvents:0}}))
 const bots=[]
 let error
 for (const [i,p] of players.entries()){
   const [x,y]=p.spawn
   const bot=await w.addBot({username:p.name,room:rooms[p.room],x,y,modules:modules[i],cpu:100})
   bots.push(bot)
   await env.set(env.keys.MEMORY+bot.id,JSON.stringify({rooms:{}}))
   await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=p.name+' '+msg.error})
 }
 assert.notEqual(bots[0].id,bots[1].id)
 const owner=o=>bots.findIndex(b=>String(o.user)===String(b.id))
 for(const [i,p] of players.entries()){
   const base=await w.roomObjects(rooms[p.room])
   assert.equal(owner(base.find(o=>o.type==='controller')),i)
   assert.equal(base.find(o=>o.type==='spawn').store.energy,300)
 }

 const frames=[],edges=rooms.map(()=>new Map()),seen=new Map(),last=new Map(),outbound=new Map()
 const contest=[0,1].map(()=>({ticks:0,first:null}))
 const result={seed,mode,variant,outage,cuts,samples:[],rooms,terrain,controllers,coords,exits,players,frames,contest,limit:ticks,
   engine:require('screeps').version,processor:require('@screeps/engine/package.json').version,
   moduleHashes:modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,digest(v)])))}
 const byRoom=new Map(rooms.map((r,i)=>[r,i]))
 const cumulative=[0,0,200,45200,180200,585200,1800200,5445200]
 const clock=Date.now()
 console.log('Starting',kind,work,players.map(p=>p.spawn))
 await server.start()
 for(let tick=1;tick<=ticks;tick++){
   const closed=tick>=outage.start&&tick<=outage.end
   if(tick===outage.start||tick===outage.end+1){
     const sources=await setOutage(server.common.storage.db,rooms,plans,bots,outage.end,closed)
     cuts.push({tick,closed,sources})
   }
   await server.tick()
   missed=0
   if(error)throw Error(error)
   const [objects,events]=await Promise.all([server.common.storage.db['rooms.objects'].find({}),
     Promise.all(active.map(j=>env.hget(env.keys.ROOM_EVENT_LOG,rooms[j])))])
   const all=rooms.map(()=>[])
   for(const o of objects)if(byRoom.has(o.room))all[byRoom.get(o.room)].push(o)
   const sources=coords.map((pair,j)=>pair.map(([x,y])=>all[j].find(o=>o.type==='source'&&o.x===x&&o.y===y)))
   const controls=all.map(os=>os.find(o=>o.type==='controller'))
   const holders=controls.map(c=>c.reservation?owner(c.reservation):-1)
   let key=tick===1||tick===ticks||tick%50===0||tick===outage.start||tick===outage.end+1
   if(closed)for(const p of plans)for(const src of sources[p.target])assert.equal(src.energy,0)
   function mark(i,k,when=tick){
     if(!players[i].milestones[k]){players[i].milestones[k]=when;key=true}
   }
   for(const [i,p] of players.entries()){
     const base=all[p.room],ctrl=controls[p.room],sp=base.find(o=>o.type==='spawn')
     const ext=base.filter(o=>o.type==='extension')
     if(ctrl.level<p.stats.rcl){
       assert.equal(p.stats.rcl,ctrl.level+1)
       assert(ctrl.level>0,'Controller lost')
       const cost=C.CONTROLLER_LEVELS[ctrl.level],loss=cost-Math.round(cost*0.9)
       p.stats.downgradeLoss=(p.stats.downgradeLoss||0)+loss
       ;(p.downgrades??=[]).push({tick,level:ctrl.level,loss})
       key=true
     }
     const vault=base.find(o=>o.type==='storage'&&owner(o)===i)
     const site=base.find(o=>o.type==='constructionSite'&&o.structureType==='storage')
     if(site)mark(i,'storageSite')
     if(vault)mark(i,'storage')
     if(vault?.store?.energy)mark(i,'savings')
     Object.assign(p.stats,{warehouse:vault?.store?.energy||0,site:site?.progress||0,away:0,awayCars:0,work:0,tick,rcl:ctrl.level,progress:ctrl.progress,bank:sp.store.energy,alive:0,carried:0,
       roads:base.filter(o=>o.type==='road').length,extensions:ext.length,stored:ext.reduce((n,o)=>n+(o.store.energy||0),0)})
     if(ctrl.level>=2)mark(i,'rcl'+ctrl.level)
     if(p.stats.roads)mark(i,'firstRoad')
     if(ext.length)mark(i,'firstExtension')
     if(holders[p.target]===i){mark(i,'reserved');p.stats.reserveTicks++}
     if(p.milestones.cross&&!p.milestones.scout){
       const intel=JSON.parse(await env.get(env.keys.MEMORY+bots[i].id)).intel
       if(intel)mark(i,'scout',intel.tick)
     }
   }
   for(const c of objects)if(c.type==='creep'){
     const i=owner(c),p=players[i],s=p.stats,j=byRoom.get(c.room)
     const id=c._id,energy=c.store.energy||0
     if(!seen.has(id)){
       const cost=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
       assert(c.body.every(b=>!['attack','ranged_attack'].includes(b.type)))
       if(c.body.some(b=>b.type==='claim'))mark(i,'claimSpawn')
       if(/^r[mc][23]-/.test(c.name))mark(i,'dispatch')
       s.spent+=cost
       seen.set(id,i)
     }
     if(c.spawning)continue
     s.alive++;s.carried+=energy
     if(/^[uw]/.test(c.name))s.work+=c.body.filter(b=>b.type==='work'&&b.hits>0).length
     if(j!==p.room){s.away++;if(/^rc/.test(c.name))s.awayCars++}
     const prev=last.get(id),a=prev?.pos,b=c.x+c.y*50
     if(j!==p.room){
       mark(i,'cross')
       if(prev?.room===p.room)outbound.set(id,energy)
     }else if(prev&&prev.room!==p.room){
       const fresh=Math.max(0,energy-(outbound.get(id)||0))
       if(fresh){if(tick>outage.end)mark(i,'restartReturn');s.returned+=fresh;s.trips++;mark(i,'firstReturn')}
     }
     if(prev?.room===j&&a!==b&&Math.abs(a%50-c.x)<=1&&Math.abs(Math.floor(a/50)-c.y)<=1)
       edges[j].set((Math.min(a,b)*2500+Math.max(a,b))*2+i,tick)
     last.set(id,{room:j,pos:b})
   }
   const touched=[0,0]
   for(const [l,raw] of events.entries())for(const {event,objectId,data} of JSON.parse(raw||'[]')){
     const j=active[l],i=seen.get(objectId),s=players[i]?.stats
     if(event===C.EVENT_HARVEST){
       s.harvested+=data.amount
       if(j!==players[i].room){
         assert.equal(j,players[i].target)
         const k=sources[j].findIndex(o=>o._id===data.targetId)
         assert(k>=0)
         assert(!closed||!data.amount,'Remote extraction during shutdown')
         if(tick>outage.end&&data.amount)mark(i,'restartMine')
         s.remoteHarvest+=data.amount;s['mine'+k]+=data.amount
         if(data.amount>0&&players[0].target===players[1].target)touched[k]|=1<<i
         mark(i,'firstHarvest')
       }
     }
     if(event===C.EVENT_UPGRADE_CONTROLLER){assert.equal(players[i].room,j);s.upgrades+=data.amount}
     if(event===C.EVENT_BUILD)s.build+=data.amount
     if(event===C.EVENT_REPAIR)s.repair+=data.energySpent
     if(event===C.EVENT_RESERVE_CONTROLLER){assert.equal(j,players[i].target);s.reserveEvents++}
     assert(![C.EVENT_ATTACK,C.EVENT_ATTACK_CONTROLLER].includes(event))
   }
   for(let k=0;k<2;k++)if(touched[k]===3){
     if(!contest[k].ticks)key=true
     contest[k].first??=tick
     contest[k].ticks++
   }
   for(const [i,{stats:s}] of players.entries()){
     assert.equal(s.upgrades,s.progress+cumulative[s.rcl]+(s.downgradeLoss||0))
     if(closed&&!s.away)mark(i,'allHome')
     if(closed&&!s.awayCars)mark(i,'carsHome')
     if(closed){s.exposure=(s.exposure||0)+s.away;s.carExposure=(s.carExposure||0)+s.awayCars}
   }
   const stopped=tick===ticks
   if(key||stopped){
     frames.push({tick,scores:players.map(p=>({...p.stats})),rooms:all.map((os,j)=>{
       const trails=[],structures=[]
       for(const [e,t] of edges[j]){
         if(t<=tick-35){edges[j].delete(e);continue}
         const a=Math.floor(e/5000),b=Math.floor(e/2)%2500
         trails.push([a%50,Math.floor(a/50),b%50,Math.floor(b/50),e%2])
       }
       for(const o of os){
         if(o.type==='storage')structures.push([o.x,o.y,'storage',owner(o),o.store.energy||0])
         if(o.type==='road')structures.push([o.x,o.y,'road',-1,o.hits])
         if(o.type==='extension')structures.push([o.x,o.y,'extension',owner(o),o.store.energy||0])
         if(o.type==='constructionSite')structures.push([o.x,o.y,o.structureType+'Site',owner(o),Math.floor(o.progress*100/o.progressTotal)])
       }
       return {dots:os.filter(o=>o.type==='creep'&&!o.spawning).map(o=>[o.name,o.x,o.y,o.store.energy||0,owner(o)]),
         sources:sources[j].map(o=>o.energy),piles:os.filter(o=>o.type==='energy').map(o=>[o.x,o.y,o.energy]),
         structures,trails,holder:holders[j],reservation:Math.max(0,(controls[j].reservation?.endTime||0)-tick-1)}
     })})
     result.end=tick
   }
   if(tick%500===0||tick===50||stopped||tick===outage.start||tick===outage.end+1){
     const logistics=await Promise.all(bots.map(async bot=>{
       const {budget15,evac15,alert15,starvation,roi}=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
       if(variant==='v15')assert.equal(!!alert15,closed,'Alarm mismatch')
       return {budget15,evac15,alert15,starvation,roi}
     }))
     result.samples.push({tick,logistics})
     console.log(id,tick,Math.round(tick*1000/(Date.now()-clock)),JSON.stringify(players.map(({stats:s})=>[s.upgrades,s.remoteHarvest,s.returned,s.alive,s.site,s.warehouse,s.away,s.work])))
     fs.writeFileSync('results/'+id+'-progress.json',JSON.stringify({players,contest,logistics,frame:frames.at(-1)}))
     if(tick===500||tick===3000||tick%5000===0)fs.writeFileSync('results/preview/'+id+'.json',JSON.stringify(result))
   }
   if(stopped)break
 }
 assert.equal(Number(await w.gameTime),result.end+1)
 for(const [i,p] of players.entries())assert.equal((await bots[i].getData('gcl'))-1,p.stats.upgrades)
 const final=(await Promise.all(rooms.map(r=>w.roomObjects(r)))).flat()
 assert.equal(final.filter(o=>o.type==='source').reduce((n,o)=>n+(o.invaderHarvested||0),0),players.reduce((n,p)=>n+p.stats.harvested,0))
 fs.writeFileSync('results/'+id+'.json',JSON.stringify(result))
 console.log('Verified',kind,JSON.stringify(players))
 server.stop()
 process.exit(0)
}
run().catch(fail)

'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
process.chdir(__dirname)


const [id,count='70000',strategy='empire',jobs='2']=process.argv.slice(2)
const seed=11989,mode=strategy,ticks=+count,kind='empire-'+id,width=+jobs
assert(/^[a-z0-9_-]+$/.test(id)&&mode==='empire')
assert([1,2,3].includes(width)&&Number.isInteger(ticks)&&ticks>0&&ticks<=70000)
assert(width<=+(process.env.CODEX_LOCAL_WORKERS||1))
const {world,players:plans,modules}=require('./world.cjs').prepare(seed,mode)
const {rooms,terrain,controllers,coords,exits}=world,homes=[0,8,2]
const active=rooms.map((_,i)=>i)
const dir=path.resolve('runs',id)
fs.mkdirSync('runs',{recursive:true})
fs.mkdirSync(dir)
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
assert.equal(modules[0].adaptive,modules[1].adaptive)
const work=path.join(dir,'engine')
const port=process.platform==='win32'?'\\\\.\\pipe\\tri-'+crypto.randomUUID():+process.env.TRI_PORT||26959
const server=new ScreepsServer({port,path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
process.env.STORAGE_HOST='127.0.0.1'
const resume=require('./resume.cjs')
const prior=process.argv[6]?resume.open(process.argv[6],dir,work,server):null
const engine=require('../engine.cjs')
engine.accelerated(server,server.startProcess.bind(server),width)
function fail(e){console.error(kind,work,e);server.stop();process.exit(1)}
server.on('error',fail)
let num=0,previous=0,idle=0
const timer=setInterval(()=>{idle=previous===num?idle+1:0;previous=num;if(idle>=18)fail(Error('18 missed progress checks'))},10000)
const C=server.constants
async function run(){
 const w=server.world
 if(prior)await w.load();else await w.reset()
 const {env,pubsub}=server.common.storage
 if(!prior){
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

 }
 const players=homes.map((room,i)=>({name:['West','East','North'][i],room,spawn:plans[i].spawn,
   policy:plans[i].policy,targets:plans[i].targets,milestones:{},
   stats:{tick:0,rcl:1,progress:0,harvested:0,upgrades:0,alive:0,bank:300,spent:0,carried:0,
     remoteHarvest:0,byRoom:Array(9).fill(0),outside:0,returned:0,trips:0,roads:0,extensions:0,stored:0,
     build:0,repair:0,reserveTicks:0,reserveEvents:0,attacks:0,damage:0,wounds:0,assaults:0,armyCost:0,expansionCost:0,guards:0,citySpawns:0,cityBirths:0,cityUpgrades:0,cityHarvest:0,cities:1,gcl:1,sites:0,fields:0,skirmish:Array(9).fill(0)}}))
 const bots=[]
 let error
 for (const [i,p] of players.entries()){
   const [x,y]=p.spawn
   const bot=prior?prior.bot(i):await w.addBot({username:p.name,room:rooms[p.room],x,y,modules:modules[i],cpu:300})
   bots.push(bot)
   if(!prior)await env.set(env.keys.MEMORY+bot.id,JSON.stringify({rooms:{}}))
   await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)error=p.name+' '+msg.error})
 }
 assert.equal(new Set(bots.map(b=>b.id)).size,3)
 const owner=o=>bots.findIndex(b=>String(o.user)===String(b.id))
 for(const [i,p] of players.entries()){
   const base=await w.roomObjects(rooms[p.room])
   assert.equal(owner(base.find(o=>o.type==='controller')),i)
   if(!prior)assert.equal(base.find(o=>o.type==='spawn').store.energy,300)
 }

 const edges=rooms.map(()=>new Map()),seen=new Map(),last=new Map(),outbound=new Map()
 const contest=rooms.map(()=>({ticks:0,first:null,triple:0,same:0,pairs:[0,0,0]}))
 const result={version:'V10 both / empire',seed,mode,rooms,terrain,controllers,coords,exits,players,width,contest,limit:ticks,
   engine:require('screeps').version,processor:require('@screeps/engine/package.json').version,
   moduleHashes:modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,digest(v)])))}
 const byRoom=new Map(rooms.map((r,i)=>[r,i]))
 const maxGcl=g=>Math.floor(Math.pow((g+1)/C.GCL_MULTIPLY,1/C.GCL_POW))+1
 const through=prior?.through||0
 let first,frameCount=prior?.frameCount||0
 const clock=Date.now()
 const trace=crypto.createHash('sha256')
 console.log('Starting',kind,work,players.map(p=>p.spawn))
 if(prior)prior.restore({players,contest,result,trace,owner,seen,last,outbound,edges})
 assert.equal(Number(await w.gameTime),through+1)
 await server.start()
 for(let tick=through+1;tick<=ticks;tick++){
   await server.tick()
   num++; if(tick===through+51)first=Date.now()
   if(error)throw Error(error)
   const [objects,events]=await engine.snapshot(server.common.storage,rooms,tick<=through+5||tick%2000===0)
   const all=rooms.map(()=>[])
   for(const o of objects)if(byRoom.has(o.room))all[byRoom.get(o.room)].push(o)
   const sources=coords.map((pair,j)=>pair.map(([x,y])=>all[j].find(o=>o.type==='source'&&o.x===x&&o.y===y)))
   const controls=all.map(os=>os.find(o=>o.type==='controller'))
   const flags=controls.map(owner)
   const holders=controls.map(c=>c.reservation?owner(c.reservation):-1)
   let key=tick===1||tick===ticks||tick%50===0
   function mark(i,k,when=tick){
     if(!players[i].milestones[k]){players[i].milestones[k]=when;key=true}
   }
   for(const [i,p] of players.entries()){
     const base=all[p.room],ctrl=controls[p.room],sp=base.find(o=>o.type==='spawn')
     const ext=base.filter(o=>o.type==='extension')
     Object.assign(p.stats,{tick,rcl:ctrl.level,progress:ctrl.progress,bank:sp.store.energy,alive:0,carried:0,
       roads:base.filter(o=>o.type==='road').length,extensions:ext.length,stored:ext.reduce((n,o)=>n+(o.store.energy||0),0)})
     if(ctrl.level>=2)mark(i,'rcl'+ctrl.level)
     if(p.stats.roads)mark(i,'firstRoad')
     if(ext.length)mark(i,'firstExtension')
     const s=p.stats
     s.outside=0;s.guards=0;s.sites=0;s.citySpawns=0
     s.cities=flags.filter(h=>h===i).length
     for(const [j,h] of flags.entries())if(i===h&&j!==p.room){
       mark(i,'claim'+j);mark(i,'second')
       const population=all[j]
       if(population.some(o=>o.type==='constructionSite'&&o.structureType==='spawn'))s.sites++
       if(population.some(o=>o.type==='spawn'&&owner(o)===i)){s.citySpawns++;mark(i,'online'+j);mark(i,'online')}
       if(controls[j].level>=2)mark(i,'city'+j+'level'+controls[j].level)
     }
     if(holders.includes(i)){mark(i,'reserved');p.stats.reserveTicks++}
   }
   for(const c of objects)if(c.type==='creep'){
     const i=owner(c),p=players[i],s=p.stats,j=byRoom.get(c.room)
     const id=c._id,energy=c.store.energy||0
     if(!seen.has(id)){
       const cost=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
       if(c.name.startsWith('guard-')){assert.equal(i,0);s.armyCost+=cost;mark(i,'mobilize')}
       if(c.name.startsWith('settler-')||c.name.startsWith('envoy-'))s.expansionCost+=cost
       if(j!==p.room){s.cityBirths++;mark(i,'localBirth')}
       if(c.body.some(b=>b.type==='claim'))mark(i,'claimSpawn')
       if(/^r[mc]\d+-/.test(c.name))mark(i,'dispatch')
       s.spent+=cost
       seen.set(id,i)
     }
     if(c.spawning)continue
     s.alive++;s.carried+=energy
     if(c.name.startsWith('guard-'))s.guards++
     const prev=last.get(id),a=prev?.pos,b=c.x+c.y*50
     if(j!==p.room){
       mark(i,'cross');s.outside++
       if(prev?.room===p.room)outbound.set(id,energy)
     }else if(prev&&prev.room!==p.room){
       const fresh=Math.max(0,energy-(outbound.get(id)||0))
       if(fresh){s.returned+=fresh;s.trips++;mark(i,'firstReturn')}
     }
     if(prev?.room===j&&a!==b&&Math.abs(a%50-c.x)<=1&&Math.abs(Math.floor(a/50)-c.y)<=1)
       edges[j].set((Math.min(a,b)*2500+Math.max(a,b))*3+i,tick)
     last.set(id,{room:j,pos:b})
   }
   const touched=new Uint8Array(18)
   for(const [l,raw] of events.entries())for(const {event,objectId,data} of JSON.parse(raw||'[]')){
     const j=active[l],i=seen.get(objectId),s=players[i]?.stats
     if(event===C.EVENT_HARVEST){
       s.harvested+=data.amount
       if(j!==players[i].room&&flags[j]===i)s.cityHarvest+=data.amount
       if(j!==players[i].room){
         assert(players[i].targets.includes(j))
         const k=sources[j].findIndex(o=>o._id===data.targetId)
         assert(k>=0)
         s.remoteHarvest+=data.amount;s.byRoom[j]+=data.amount
         if(data.amount>0)touched[2*j+k]|=1<<i
         mark(i,'firstHarvest')
       }
     }
     if(event===C.EVENT_UPGRADE_CONTROLLER){assert.equal(flags[j],i);s.upgrades+=data.amount;if(players[i].room!==j)s.cityUpgrades+=data.amount}
     if(event===C.EVENT_BUILD)s.build+=data.amount
     if(event===C.EVENT_REPAIR)s.repair+=data.energySpent
     if(event===C.EVENT_RESERVE_CONTROLLER){assert(players[i].targets.includes(j));s.reserveEvents++}
     if(event===C.EVENT_ATTACK&&s){
       s.attacks++;s.damage+=data.damage;s.skirmish[j]+=data.damage;mark(i,'firstStrike');mark(i,'strike'+j)
       const victim=seen.get(data.targetId)
       if(victim!=null)players[victim].stats.wounds+=data.damage
     }
     if(event===C.EVENT_ATTACK_CONTROLLER&&s){s.assaults++;mark(i,'breach')}
   }
   for(let j=0;j<9;j++){
     const a=touched[2*j],b=touched[2*j+1],u=a|b,rec=contest[j]
     if(!u||!(u&(u-1)))continue
     if(!rec.ticks)key=true
     rec.first??=tick;rec.ticks++
     if(u===7)rec.triple++
     if((a&(a-1))||(b&(b-1)))rec.same++
     ;[3,5,6].forEach((m,k)=>{if((u&m)===m)rec.pairs[k]++})
   }
   for(const [i,{stats:s}] of players.entries()){
     s.gcl=maxGcl(s.upgrades)
     if(s.gcl>=2)mark(i,'gcl'+s.gcl)
     assert(s.cities<=s.gcl)
   }
   const stopped=tick===ticks
   if(key||stopped){
     const decisions=await Promise.all(bots.map(async (bot,i)=>{
       const m=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
       const target=k=>m.campaign?.[k]?plans[i].order[m.campaign[k]]:null
       return {fields:m.dispatch?.fields.length||0,flowMoves:m.flowMoves||0,relays:m.relays||0,raid:target('raid'),goal:target('goal'),targets:[...new Set((m.dispatch?.fields||[]).map(f=>plans[0].order[f>>1]))],seen:Object.keys(m.survey||{}).length}
     }))
     const frame={tick,contest,scores:players.map((p,i)=>({...p.stats,...decisions[i]})),rooms:all.map((os,j)=>{
       const trails=[],structures=[]
       for(const [e,t] of edges[j]){
         if(t<=tick-35){edges[j].delete(e);continue}
         const a=Math.floor(e/7500),b=Math.floor(e/3)%2500
         trails.push([a%50,Math.floor(a/50),b%50,Math.floor(b/50),e%3])
       }
       for(const o of os){
         if(o.type==='spawn'&&!homes.includes(j))structures.push([o.x,o.y,'city',owner(o),o.store.energy||0])
         if(o.type==='road')structures.push([o.x,o.y,'road',-1,o.hits])
         if(o.type==='extension')structures.push([o.x,o.y,'extension',owner(o),o.store.energy||0])
         if(o.type==='constructionSite')structures.push([o.x,o.y,o.structureType+'Site',owner(o),Math.floor(o.progress*100/o.progressTotal)])
       }
       return {dots:os.filter(o=>o.type==='creep'&&!o.spawning).map(o=>[o.name,o.x,o.y,o.store.energy||0,owner(o)]),
         sources:sources[j].map(o=>o.energy),piles:os.filter(o=>o.type==='energy').map(o=>[o.x,o.y,o.energy]),
         city:flags[j],rcl:controls[j].level||0,progress:controls[j].progress||0,structures,trails,holder:holders[j],reservation:Math.max(0,(controls[j].reservation?.endTime||0)-tick-1)}
     })}
     fs.appendFileSync(path.join(dir,'frames.ndjson'),JSON.stringify(frame)+'\n')
     frameCount++
     result.end=tick
     trace.update(JSON.stringify([tick,frame.scores,contest,frame.rooms.map(r=>[r.sources,r.holder,r.dots.sort()])]))
   }
   if(tick%500===0||tick===50||stopped||tick===ticks){
     const elapsed=Date.now()-clock,rate=first?Math.round((tick-through-50)*1e5/(Date.now()-first))/100:null
     Object.assign(result,{frameCount,elapsed,rate})
     console.log(id,tick,rate,JSON.stringify(players.map(({stats:s})=>[s.upgrades,s.remoteHarvest,s.returned,s.alive,s.gcl,s.cities,s.citySpawns,s.damage])))
     fs.writeFileSync(path.join(dir,'progress.json'),JSON.stringify(result))
     if(tick%500===0)await resume.save({dir,env,result,edges,seen,outbound,last})
     if(tick%1000===0&&fs.existsSync('publish.cjs')){
       try{require('./publish.cjs')(dir,result)}catch(e){console.warn('Snapshot deferred',e.message)}
     }
   }
   if(stopped)break
 }
 assert.equal(Number(await w.gameTime),result.end+1)
 for(const [i,p] of players.entries())assert.equal((await bots[i].getData('gcl'))-1,p.stats.upgrades)
 const final=(await Promise.all(rooms.map(r=>w.roomObjects(r)))).flat()
 assert.equal(final.filter(o=>o.type==='source').reduce((n,o)=>n+(o.invaderHarvested||0),0),players.reduce((n,p)=>n+p.stats.harvested,0)+(result.gaps||[]).reduce((n,g)=>n+g.energy,0))
 result.trace=trace.digest('hex')
 result.verified=true
 fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(result))
 if(fs.existsSync('publish.cjs'))try{require('./publish.cjs')(dir,result)}catch(e){console.warn('Publish',e.message)}
 console.log('Verified',id,result.rate,result.trace)
 server.stop()
 process.exit(0)
}
run().catch(fail)

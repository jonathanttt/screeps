'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
process.chdir(__dirname)
const {prepare}=require('./adapter.cjs')
const [kind='development',count='5500',port='26915']=process.argv.slice(2)
const control=kind==='control',duel=control||kind==='competition',seed=duel?71339:64550
assert(['development','competition','control'].includes(kind) && ['26915','26916'].includes(port))
const ticks=Number(count)
assert(Number.isInteger(ticks)&&ticks>=1&&ticks<=5500)
const {world,players:plans,modules}=prepare(seed,duel)
// Keep both scouts, the same three rooms and the same V8 code. Only the
// number of prospective neutral mines in each bot's roster changes.
if(control)for(const [i,plan] of plans.entries()){
  assert.equal(plan.remoteSources,2)
  plan.remoteSources=0
  modules[i].plan='module.exports='+JSON.stringify(plan)
}
const {terrain,controllers,coords,exits}=world
const rooms=duel?['W2N2','W1N2','W0N2']:['W2N2','W1N2']
const homes=[0,rooms.length-1]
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
server.startProcess=(name,library,env)=>start(name,library,{...env,RUNNER_THREADS:'1',MODFILE:server.opts.modfile,STORAGE_HOST:'127.0.0.1'})
function fail(e){console.error(kind,work,e);server.stop();process.exit(1)}
server.on('error',fail)
const timer=setTimeout(()=>fail(Error('No progress for 180 s')),180000)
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
   const energy=duel&&i===1?1500:3000
   for(const [x,y] of coords[i])await w.addRoomObject(name,'source',x,y,{energy,energyCapacity:energy})
   await w.addRoomObject(name,'controller',...controllers[i],{level:0})
   const ix=terrain[i].lastIndexOf('0',2448)
   await w.addRoomObject(name,'terminalNode',ix%50,Math.floor(ix/50),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
 }
 const players=homes.map((room,i)=>({name:i?'East':'West',room,spawn:plans[i].spawn,
   controller:controllers[room],steps:plans[i].steps,costs:plans[i].costs,milestones:{},bodies:[],
   stats:{tick:0,rcl:1,progress:0,harvested:0,upgrades:0,alive:0,bank:300,spent:0,carried:0,
     supplied:0,passive:0,remoteHarvest:0,mine0:0,mine1:0,returned:0,trips:0}}))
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
 const frames=[],tracks=rooms.map(()=>[]),trackPlayers=rooms.map(()=>[]),trackNames=rooms.map(()=>[])
 const seen=new Map(),lastRoom=new Map(),segments=new Map(),exported=new Map()
 const spawnIDs=new Map()
 const contest=[0,1].map(()=>({ticks:0,first:null}))
 console.log('Starting',kind,seed,work,players.map(p=>p.spawn))
 await server.start()
 for(let tick=1;tick<=ticks;tick++){
   await server.tick()
   timer.refresh()
   if(error)throw Error(error)
   const [all,events]=await Promise.all([Promise.all(rooms.map(r=>w.roomObjects(r))),
    Promise.all(rooms.map(r=>env.hget(env.keys.ROOM_EVENT_LOG,r)))])
   const objects=all.flat()
   const sources=coords.map((pair,j)=>pair.map(([x,y])=>all[j].find(o=>o.type==='source'&&o.x===x&&o.y===y)))
   let key=tick===1||tick===ticks||tick%25===0
   function mark(i,k,when=tick){
     if(!players[i].milestones[k]){players[i].milestones[k]=when;key=true}
   }
   for(const [i,p] of players.entries()){
     const base=all[p.room],ctrl=base.find(o=>o.type==='controller'),sp=base.find(o=>o.type==='spawn')
     spawnIDs.set(sp._id,i)
     Object.assign(p.stats,{tick,rcl:ctrl.level,progress:ctrl.progress,bank:sp.store.energy,alive:0,carried:0})
     if(ctrl.level>=2)mark(i,'rcl2')
     if(ctrl.level>=3)mark(i,'rcl3')
     if(p.milestones.cross&&!p.milestones.scout){
       const intel=JSON.parse(await env.get(env.keys.MEMORY+bots[i].id)).intel
       if(intel){
         p.intel=intel
         mark(i,'scout',intel.tick)
         if(intel.owner){assert(!duel);assert.equal(intel.owner,players[1-i].name);mark(i,'enemy',intel.tick)}
       }
     }
   }
   for(const c of objects.filter(o=>o.type==='creep')){
     const i=owner(c),p=players[i],s=p.stats,j=rooms.indexOf(c.room)
     const id=c._id,energy=c.store.energy||0
     if(!seen.has(id)){
       const cost=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
       assert(c.body.every(b=>!['attack','ranged_attack','claim'].includes(b.type)))
       s.spent+=cost
       p.bodies.push([c.name,c.body.map(b=>b.type).join(' '),cost,tick])
       seen.set(id,i)
     }
     if(c.spawning)continue
     s.alive++; s.carried+=energy
     if(j!==p.room){
       mark(i,'cross')
       if(!duel||control)assert(c.name.startsWith('s-'))
       if(lastRoom.get(id)===p.room)exported.set(id,energy)
     }else if(lastRoom.has(id)&&lastRoom.get(id)!==p.room){
       const fresh=Math.max(0,energy-(exported.get(id)||0))
       if(fresh){s.returned+=fresh;s.trips++;mark(i,'firstReturn')}
     }
     if(lastRoom.get(id)!==j){
       const trail=[tick]
       tracks[j].push(trail);trackPlayers[j].push(i);trackNames[j].push(c.name)
       segments.set(id,trail)
     }
     const trail=segments.get(id)
     assert.equal(trail[0]+(trail.length-1)/2,tick)
     trail.push(c.x,c.y);lastRoom.set(id,j)
   }
   const touched=[0,0]
   for(const [j,raw] of events.entries())for(const {event,objectId,data} of JSON.parse(raw||'[]')){
     const i=seen.get(objectId),s=players[i]?.stats
     if(event===C.EVENT_HARVEST){
       assert(s)
       s.harvested+=data.amount
       if(j!==players[i].room){
         assert(duel&&j===1)
         const k=sources[j].findIndex(o=>o._id===data.targetId)
         assert(k>=0)
         s.remoteHarvest+=data.amount;s['mine'+k]+=data.amount
         if(data.amount>0)touched[k]|=1<<i
         mark(i,'firstHarvest')
       }
     }
     if(event===C.EVENT_TRANSFER&&spawnIDs.has(data.targetId))players[spawnIDs.get(data.targetId)].stats.supplied+=data.amount
     if(event===C.EVENT_UPGRADE_CONTROLLER){assert.equal(players[i].room,j);s.upgrades+=data.amount}
     assert(![C.EVENT_ATTACK,C.EVENT_ATTACK_CONTROLLER].includes(event))
   }
   for(let k=0;k<2;k++)if(touched[k]===3){
     if(!contest[k].ticks)key=true
     contest[k].first??=tick
     contest[k].ticks++
   }
   for(const {stats:s} of players){
     s.passive=s.bank+s.spent-s.supplied-300
     assert(s.passive>=0&&s.passive<=tick)
     assert(s.returned<=s.remoteHarvest)
     assert.equal(s.upgrades,s.progress+(s.rcl===1?0:s.rcl===2?200:45200))
   }
   const stopped=players.every(p=>p.milestones.rcl3)
   if(key||stopped){
     frames.push({tick,scores:players.map(p=>({...p.stats})),rooms:all.map((os,j)=>({
       dots:os.filter(o=>o.type==='creep'&&!o.spawning).map(o=>[o.name,o.x,o.y,o.store.energy||0,owner(o)]),
       sources:sources[j].map(o=>o.energy),piles:os.filter(o=>o.type==='energy').map(o=>[o.x,o.y,o.energy]),structures:[]
     }))})
   }
   if(tick%250===0||stopped)console.log(kind,tick,players.map(p=>[p.stats.upgrades,p.stats.remoteHarvest,p.stats.returned,p.stats.alive,p.milestones]))
   if(stopped)break
 }
 assert.equal(Number(await w.gameTime),frames.at(-1).tick+1)
 for(const [i,p] of players.entries()){
   assert.equal((await bots[i].getData('gcl'))-1,p.stats.upgrades)
   if(ticks>=500)assert(p.milestones.cross&&p.milestones.scout)
 }
 const final=(await Promise.all(rooms.map(r=>w.roomObjects(r)))).flat()
 assert.equal(final.filter(o=>o.type==='source').reduce((n,o)=>n+(o.invaderHarvested||0),0),players.reduce((n,p)=>n+p.stats.harvested,0))
 if(ticks===5500){
   if(control)for(const p of players){
     assert(p.milestones.scout&&!p.intel.owner)
     assert(!p.bodies.some(([name])=>name.startsWith('r')))
     assert.equal(p.stats.remoteHarvest,0)
     assert.equal(p.stats.returned,0)
   }
   else if(duel)for(const p of players)assert(p.stats.remoteHarvest>0 && p.stats.returned>0)
   else for(const p of players)assert(p.milestones.enemy&&!p.stats.remoteHarvest)
   fs.mkdirSync('../results/rival',{recursive:true})
   const result={kind,seed,rooms,terrain,controllers,coords,exits,players,frames,tracks,trackPlayers,trackNames,contest,
     strategyHash:digest(modules[0].adaptive),engine:require('screeps').version,processor:require('@screeps/engine/package.json').version}
   if(control)result.moduleHashes=modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,digest(v)])))
   fs.writeFileSync('../results/rival/'+kind+'.json',JSON.stringify(result))
 }
 console.log('Verified',kind,players.map(p=>p.stats))
 server.stop()
 process.exit(0)
}
run().catch(fail)

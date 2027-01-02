'use strict'
// node --no-node-snapshot medic.cjs
// Twelve stationary lanes in one mockup WORLD. The engine processes the
// reaction, boost, damage, healing, and death intents. No equilibrium model.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const engine=require('../../../economy/tri/engine.cjs')
const room='W2N2',start=181,window=100
const defend=`
module.exports.loop=function(){
  function ok(result){if(result!==OK)throw Error('defender intent '+result)}
  const labs=Object.values(Game.structures).filter(s=>s.structureType===STRUCTURE_LAB)
  const out=labs.find(s=>s.pos.x===20)
  if(Game.time<${start}){
    const left=labs.find(s=>s.pos.x===19),right=labs.find(s=>s.pos.x===21)
    if(left.store.L&&!out.cooldown)ok(out.runReaction(left,right))
    else if(!left.store.L&&out.store.LO){
      const c=Object.values(Game.creeps).find(c=>c.name.startsWith('mLO')&&!c.body.some(p=>p.boost))
      if(c)ok(out.boostCreep(c,1))
    }
    return
  }
  for(const c of Object.values(Game.creeps)){
    const target=c.name[0]==='m'&&Game.creeps['c'+c.name.slice(1)]
    if(target)ok(c.heal(target))
  }
}`
const raid=`
module.exports.loop=function(){
  if(Game.time<${start})return
  const targets=Game.rooms['${room}'].find(FIND_HOSTILE_CREEPS)
  for(const c of Object.values(Game.creeps)){
    const victim=targets.find(v=>v.name==='c'+c.name.slice(1))
    if(victim&&c.rangedAttack(victim)!==OK)throw Error('attacker intent')
  }
}`
async function run(){
  assert(process.execArgv.includes('--no-node-snapshot'))
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  process.env.STORAGE_HOST='127.0.0.1'
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'industry-lo-'))
  const server=new ScreepsServer({port:39881,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
  engine.accelerated(server,server.startProcess.bind(server),1)
  const w=server.world,C=server.constants
  let failure=null
  server.on('error',e=>{failure=e})
  try{
    await w.reset()
    const {db,pubsub,env}=server.common.storage
    await env.del(env.keys.ACTIVE_ROOMS)
    const bots=[]
    for(const [name,username,main] of [[room,'Medic',defend],['W1N2','Raider',raid]]){
      await w.addRoom(name)
      await w.setTerrain(name,new TerrainMatrix())
      await w.addRoomObject(name,'controller',10,10,{level:0})
      await w.addRoomObject(name,'terminalNode',42,42,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
      const bot=await w.addBot({username,room:name,x:8,y:8,modules:{main}})
      await pubsub.subscribe('user:'+bot.id+'/console',raw=>{
        const msg=JSON.parse(raw)
        if(msg.error)failure=new Error(msg.error)
      })
      bots.push(bot.id)
    }
    await db['rooms.objects'].update({room,type:'controller'},{$set:{level:6,safeMode:0,downgradeTime:15000}})
    for(const [x,y,type] of [[19,20,'L'],[21,20,'O'],[20,19,null]]){
      await w.addRoomObject(room,'lab',x,y,{user:bots[0],hits:C.LAB_HITS,hitsMax:C.LAB_HITS,
        cooldownTime:0,store:type?{energy:0,[type]:90}:{energy:60},
        storeCapacityResource:{energy:C.LAB_ENERGY_CAPACITY,...(type?{[type]:C.LAB_MINERAL_CAPACITY}:{})},
        storeCapacity:type?null:C.LAB_ENERGY_CAPACITY+C.LAB_MINERAL_CAPACITY})
    }
    const creep=(name,x,y,types)=>w.addRoomObject(room,'creep',x,y,{
      name,user:bots[name[0]==='a'?1:0],ageTime:1501,fatigue:0,spawning:false,store:{energy:0},
      storeCapacity:types.filter(t=>t==='carry').length*C.CARRY_CAPACITY,
      body:types.map(type=>({type,hits:100})),hits:100*types.length,hitsMax:100*types.length,
      notifyWhenAttacked:false})
    const lanes=[],cargo=['carry','carry','carry','move','move']
    for(const [row,kind] of ['none','single','double','LO'].entries())for(const n of [1,2,3]){
      const boosted=kind==='LO',x=boosted?18+n:4+n*8,y=boosted?17:28+row*6
      const id=kind+n
      const body=kind==='none'?[]:kind==='double'?['move','move','heal','heal']:['move','heal']
      if(body.length)await creep('m'+id,x,y+1,body)
      await creep('c'+id,x,y,cargo)
      await creep('a'+id,x,y-2,Array(n).fill('ranged_attack').concat(Array(n).fill('move')))
      lanes.push({id,medic:kind,incoming:n*C.RANGED_ATTACK_POWER,
        spawnEnergy:body.reduce((v,p)=>v+C.BODYPART_COST[p],0),spawnTicks:body.length*C.CREEP_SPAWN_TIME,
        reagentLO:boosted?C.LAB_BOOST_MINERAL:0,boostEnergy:boosted?C.LAB_BOOST_ENERGY:0,
        death:null,hp:500,attacks:0,healIssued:0,healEffective:0})
    }
    await server.start()
    const reactions=[],boosts=[]
    let peak=0
    for(let tick=1;tick<start+window;tick++){
      await server.tick()
      if(failure)throw failure
      const objects=await w.roomObjects(room)
      const out=objects.find(o=>o.type==='lab'&&o.x===20)
      const medics=objects.filter(c=>c.type==='creep'&&c.body.some(b=>b.boost==='LO'))
      if(tick<start){
        if((out.store.LO||0)>peak){peak=out.store.LO;reactions.push(tick)}
        if(medics.length>boosts.length)boosts.push(tick)
        if(tick===start-1){
          assert.equal(peak,90)
          assert.equal(reactions.length,18)
          assert.equal(boosts.length,3)
          for(const m of medics)assert(m.name.startsWith('mLO'))
          for(const lab of objects.filter(o=>o.type==='lab'))assert.equal(Object.values(lab.store).reduce((a,b)=>a+b,0),0)
          for(const l of lanes)l.target=objects.find(c=>c.name==='c'+l.id)._id
        }
        continue
      }
      const events=JSON.parse(await env.hget(env.keys.ROOM_EVENT_LOG,room)||'[]')
      for(const l of lanes){
        if(l.death)continue
        const target=objects.find(c=>c._id===l.target)
        const impacts=events.filter(e=>e.data?.targetId===l.target)
        const damage=impacts.filter(e=>e.event===C.EVENT_ATTACK).reduce((a,e)=>a+e.data.damage,0)
        const heal=impacts.filter(e=>e.event===C.EVENT_HEAL).reduce((a,e)=>a+e.data.amount,0)
        assert.equal(damage,l.incoming)
        assert.equal(heal,{none:0,single:12,double:24,LO:24}[l.medic])
        l.attacks++
        l.healIssued+=heal
        // Effective healing is measured only on ticks with a surviving target.
        if(target){
          l.healEffective+=target.hits-l.hp+damage
          l.hp=target.hits
        }else{
          l.death=l.attacks
          l.hp=0
        }
      }
    }
    assert(!fs.readFileSync(path.join(dir,'logs','engine_processor.log'),'utf8').includes('Error processing room'))
    for(const l of lanes){
      delete l.target
      assert.equal(l.death??window,l.attacks)
      if(l.medic==='LO'){
        const ref=lanes.find(r=>r.incoming===l.incoming&&r.medic==='double')
        assert.deepEqual([l.hp,l.death,l.healIssued],[ref.hp,ref.death,ref.healIssued])
      }
    }
    return {engine:require('@screeps/engine/package.json').version,room,rcl:6,start,window,
      scenario:'Fixed ranged fire at range 2 on 500 HP empty carriers. Medics adjacent and untargeted. Preplaced units, buildings and lab reagents. No movement, harvest, hauling or market.',
      notes:'Spawn costs cover only the medic. Death counts combat ticks including the fatal hit. Heal issued counts events, effective counts restored HP on surviving ticks only.',
      cargo,labInputs:{L:90,O:90,energy:60},reactions,boosts,lanes}
  }finally{server.stop()}
}
if(require.main===module)run().then(r=>{
  fs.writeFileSync(path.join(__dirname,'medic-results.json'),JSON.stringify(r,null,2)+'\n')
  console.table(r.lanes);process.exit(0)
},e=>{console.error(e);process.exit(1)})

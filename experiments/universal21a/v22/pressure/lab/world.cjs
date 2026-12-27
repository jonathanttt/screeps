'use strict'
const assert=require('node:assert/strict')
const fixture=require('./fixture.json')
const terrain=require('../../../../universalc/fixture-84965224.json')
const raid=require('../../../../universalc/lab/raid.json').objects.filter(o=>o.enemy)
const home='E53N17',north='E53N18',east='E54N17'
const rooms=[home,north,east,'E53N16','E52N17']

// Synthetic opposition. Northern occupation lasts 450 ticks. On the home
// incursion, two historical unboosted bodies advance from the northern exit.
function patrol(){
  const breacher=Game.creeps.breach
  for(const c of Object.values(Game.creeps)){
    const near=c.pos.findClosestByRange(FIND_HOSTILE_CREEPS)
    if(c.name==='screen'){
      if(near&&c.pos.getRangeTo(near)<=3)c.rangedAttack(near)
      if(near&&c.pos.getRangeTo(near)>2)c.moveTo(near,{range:2,maxRooms:1,reusePath:4})
      continue
    }
    if(c.name==='support'){
      const focus=breacher&&breacher.hits<breacher.hitsMax?breacher:c
      if(c.pos.isNearTo(focus))c.heal(focus)
      else if(c.pos.getRangeTo(focus)<=3)c.rangedHeal(focus)
      if(breacher&&!c.pos.isNearTo(breacher))c.moveTo(breacher,{maxRooms:1})
      continue
    }
    const tower=c.pos.findClosestByRange(FIND_HOSTILE_STRUCTURES,{filter:t=>t.structureType===STRUCTURE_TOWER})
    const obj=tower||near
    if(near&&c.pos.getRangeTo(near)<=3)c.rangedAttack(near)
    else if(obj&&c.pos.getRangeTo(obj)<=3)c.rangedAttack(obj)
    if(!obj)continue
    if(c.pos.isNearTo(obj)){if(tower)c.dismantle(tower);else c.attack(obj)}
    else c.moveTo(obj,{range:1,maxRooms:1,reusePath:4})
  }
}
function memory(o){
  const role=o.role
  if(/^[mcu]\d+$/.test(role))return {v13e:true,key:role+'-'+o.slot,role:role[0],field:+role.slice(1),slot:o.slot,out:role.startsWith('c')&&o.energy>0}
  if(['d','b'].includes(role))return {v13e:true,role,infra:true}
  return {v13e:true,role,remote:true,home,target:role==='scout'?'E53N16':north,returning:role==='rc'&&o.energy>0}
}
function population(load){
  if(load==='north')return fixture
  if(load==='home')return fixture.filter(o=>o.type!=='creep'||!['rc','rm','rv'].includes(o.role))
  if(load==='freight'){
    // Synthetic backlog. One existing miner, no haulers, proven receipts
    // and two empty Extensions. Keep the historical home succession.
    return [...fixture.filter(o=>o.role!=='rc').map(o=>o.room===north&&o.type==='controller'?{...o,reserved:2000}:o),
      ...[19,20].map(y=>({room:home,type:'extension',x:10,y,energy:0}))]
  }
  assert.equal(load,'crew')
  const occupied=new Set(fixture.filter(o=>o.room===home).map(o=>o.x+50*o.y))
  const plain=terrain.rooms[home].terrain[0].terrain
  const extra=[]
  for(let i=0;i<10;i++){
    const role=(i%2?'u':'c')+Math.floor(i/2)%2
    const c=fixture.find(o=>o.type==='creep'&&o.role===role&&!o.spawning)
    const cells=[]
    for(let y=2;y<48;y++)for(let x=2;x<48;x++){
      const k=x+50*y
      if(plain[k]==='0'&&!occupied.has(k))cells.push({k,x,y,d:Math.max(Math.abs(x-c.x),Math.abs(y-c.y))})
    }
    const {x,y,k}=cells.sort((a,b)=>a.d-b.d||a.k-b.k)[0]
    occupied.add(k)
    extra.push({...c,x,y,slot:10+i,ttl:1200,energy:0,fatigue:0})
  }
  return [...fixture,...extra]
}
async function setup(server,TerrainMatrix,modules,scenario,clock={screen:260,raid:540},load='north',sealed=false){
  const w=server.world,C=server.constants
  await w.reset()
  const {db,env}=server.common.storage
  await env.del(env.keys.ACTIVE_ROOMS)
  for(const name of rooms){
    await w.addRoom(name)
    const t=new TerrainMatrix(),snap=terrain.rooms[name],bits=snap.terrain[0].terrain
    assert.equal(bits.length,2500)
    for(let i=0;i<2500;i++)if(+bits[i])t.set(i%50,Math.floor(i/50),(+bits[i])&1?'wall':'swamp')
    if(sealed&&name!==home)for(let k=0;k<50;k++){
      if(name!=='E53N16')t.set(k,0,'wall')
      if(name!==north)t.set(k,49,'wall')
      if(name!==east)t.set(0,k,'wall')
      if(name!=='E52N17')t.set(49,k,'wall')
    }
    await w.setTerrain(name,t)
    for(const {type,x,y} of snap.a.objects){
      if(type==='controller')await w.addRoomObject(name,type,x,y,{level:0})
      if(type==='source'&&name!==home&&name!==north)await w.addRoomObject(name,type,x,y,{energy:3000,energyCapacity:3000})
      if(type==='terminalNode')await w.addRoomObject(name,type,x,y,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
    }
  }
  const spawn=fixture.find(o=>o.type==='spawn')
  const bot=await w.addBot({username:'Colony',cpu:150,room:home,x:spawn.x,y:spawn.y,modules})
  const other=await w.addBot({username:'Pressure',cpu:60,room:east,x:30,y:20,modules:{main:'module.exports.loop='+patrol.toString()}})
  const objects=db['rooms.objects'],creeps={}
  for(const room of ['E53N16','E52N17'])await objects.update({room,type:'controller'},{$set:{reservation:{user:other.id,endTime:5000}}})
  const addUnit=(o,name,user)=>w.addRoomObject(o.room,'creep',o.x,o.y,{user,name,
    body:o.body.map(type=>({type,hits:100})),hits:o.body.length*100,hitsMax:o.body.length*100,
    ...(o.spawning?{}:{ageTime:o.ttl+1}),store:{energy:o.energy||0},
    storeCapacity:o.body.filter(p=>p===C.CARRY).length*50,spawning:!!o.spawning,fatigue:o.fatigue||0,actionLog:{}})
  for(const [index,o] of population(load).entries()){
    const {room,type,x,y,energy,hits,hitsMax}=o
    const add=props=>w.addRoomObject(room,type,x,y,props)
    if(type==='controller'&&room===home)await objects.update({room,type},{$set:{level:o.level,
      progress:o.progress,downgradeTime:1+o.downgrade,safeMode:1+o.safe,safeModeCooldown:1+o.cooldown,safeModeAvailable:o.charges}})
    if(type==='controller'&&room===north)await objects.update({room,type},{$set:{reservation:load==='home'?{user:other.id,endTime:5000}:{user:bot.id,endTime:o.reserved+1}}})
    if(type==='source')await add({energy,energyCapacity:o.capacity,nextRegenerationTime:o.regen+1})
    if(type==='constructedWall')await add({hits,hitsMax:C.WALL_HITS_MAX})
    if(type==='road')await add({hits,hitsMax,nextDecayTime:o.decay+1})
    if(type==='energy')await add({energy,resourceType:C.RESOURCE_ENERGY})
    if(['extension','tower','storage'].includes(type)){
      const hp=C[type.toUpperCase()+'_HITS']
      await add({user:bot.id,hits:hp,hitsMax:hp,store:{energy},
        ...(type==='storage'?{storeCapacity:C.STORAGE_CAPACITY}:{storeCapacityResource:{energy:type==='tower'?1000:50}}),
        actionLog:{},notifyWhenAttacked:false})
    }
    if(type==='creep'){
      const name='v13e-'+o.role+'-'+(o.slot==null?'':o.slot+'-')+'fixture'+index
      creeps[name]=memory(o)
      if(o.spawning)await objects.update({room,type:'spawn'},{$set:{store:{energy:spawn.energy},spawning:{name,needTime:spawn.need,spawnTime:1+spawn.remaining}}})
      await addUnit(o,name,bot.id)
    }
  }
  async function wave(tick){
  if(tick===clock.screen&&scenario!=='peace')await addUnit({room:north,x:28,y:46,ttl:tick-1+450,
    body:[...Array(5).fill('ranged_attack'),...Array(5).fill('move')]},'screen',other.id)
  if(scenario==='siege'&&[0,40,80,120].includes(tick-clock.raid)){
    for(const [i,name] of ['breach','support'].entries())await addUnit({room:home,x:28+i,y:1,ttl:tick-1+35,body:raid[i].parts},name,other.id)
  }
  }
  const key=env.keys.MEMORY+bot.id
  const v13e={since:-20000}
  if(load==='freight')v13e.outposts={home,rooms:{[north]:{paid:1500,back:3000,seen:0}},delivered:3000,spent:1500,reinvest:1500}
  await env.set(key,JSON.stringify({v13eDefense:{entry:[28,0]},v13e,creeps}))
  return {key,bot,other,wave}
}
module.exports={setup,home,north,rooms,population}

'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const modules=require('./world.cjs').prepare(11989)
const terrain=modules.world.terrain
test('the same player keeps their colour across seat, strategy and map changes',()=>{
 const identity=require('./viewer.js')
 const accounts=[{name:'West'},{name:'East'},{name:'North'}]
 const a=identity(accounts)
 assert.deepEqual(a.map(v=>v.name),['青綠','橘紅','紫色'])
 const b=identity([{playerId:'P03',room:75,policy:'economy'},{name:'West',room:20},{playerId:'P04',room:0}])
 assert.deepEqual(b[0],a[2]);assert.deepEqual(b[1],a[0])
 assert.equal(new Set(b.map(p=>p.color)).size,3)
 assert.throws(()=>identity([{name:'North'},{playerId:'P03'}]))
})
const bodies={WORK:'work',CARRY:'carry',CLAIM:'claim',MOVE:'move',ATTACK:'attack',RESOURCE_ENERGY:'energy',
 FIND_MY_SPAWNS:'spawns',FIND_MY_CONSTRUCTION_SITES:'sites',FIND_SOURCES:'sources',FIND_HOSTILE_CREEPS:'hostiles',STRUCTURE_SPAWN:'spawn',OK:0}
function mock(idx,gcl=1){
 const P=modules.players[idx],Game={rooms:{},creeps:{},time:50000,gcl:{level:gcl}}
 const Memory={survey:{3:{traffic:4,blocked:false,reservation:'self',seen:49999}}}
 const sp={owner:{username:'self'},room:{controller:{level:5}}}
 const run=Function('require','exports','Game','Memory',...Object.keys(bodies),'RoomPosition',
   modules.modules[idx].campaign+';return exports.run')(k=>k==='plan'?P:{go:()=>{}},{},Game,Memory,...Object.values(bodies),class{})
 const turn=()=>run(sp,Array(48).fill({}),7)
 return {P,Game,Memory,turn}
}
test('three independent accounts run V10 on all remote routes',()=>{
 assert.deepEqual(modules.players.map(p=>p.policy),['conquer','economy','avoid'])
 for(const [i,m] of modules.modules.entries()){
  assert.equal(m.hub,fs.readFileSync(path.join(__dirname,'v10/hub.js'),'utf8').replaceAll('\r\n','\n'))
  assert.match(m.adaptive,/hub\.relay/);assert.match(m.transit,/flow'\).steer/)
  assert.equal(modules.players[i].routes.length,15)
  assert.match(m.scout,/!v.owner/)
 }
})
test('only the western account sends raiders and tries to break reservations',()=>{
 for(let i=0;i<3;i++){
  const {turn,Memory,Game}=mock(i)
  Memory.survey[3].blocked=true;Memory.survey[3].reservation='other'
  assert.equal(turn()?.memory.role,i===0?'guard':undefined)
  for(const k of [1,2])Game.creeps[k]={spawning:true,memory:{role:'guard',mission:true,j:3}}
  assert.equal(turn()?.memory.role,i===0?'envoy':undefined)
 }
})
test('no city without GCL and no forced claim through a hostile reservation',()=>{
 for(let i=0;i<3;i++){
  const {turn,Game,Memory}=mock(i)
  turn();assert(!Memory.campaign.goal)
  Game.gcl.level=2;Memory.survey[3].blocked=true
  turn();assert(!Memory.campaign.goal)
  Memory.survey[3].blocked=false
  const req=turn();assert.equal(req.memory.role,'envoy')
  const room=Game.rooms[modules.players[i].rooms[3]]={name:modules.players[i].rooms[3],controller:{reservation:{username:'self'}}}
  let calls=0
  Game.creeps.envoy={memory:req.memory,room,pos:{inRangeTo:()=>true},ticksToLive:450,
   owner:{username:'self'},claimController:()=>calls++}
  turn();assert.equal(calls,1)
 }
})
test('owned city creates a real site and can replace settlers using its own energy',()=>{
 for(let idx=0;idx<3;idx++){
  const {P,Game,Memory,turn}=mock(idx,2)
  Memory.survey[3].owner='self'
  const j=3,name=P.rooms[j],controller={my:true,level:1,pos:{x:P.controllers[j][0],y:P.controllers[j][1]}}
  let site,locallySpawned
  const index={spawns:[],sites:[],sources:P.coords[j].map(([x,y])=>({pos:{x,y}}))}
  Game.rooms[name]={name,controller,find:kind=>index[kind],energyAvailable:300,
   createConstructionSite:(x,y,structureType)=>{site={x,y,structureType};return 0}}
  const build=turn()
  assert.equal(site.structureType,'spawn');assert.equal(terrain[P.order[j]][site.y*50+site.x],'0')
  assert.equal(build.memory.role,'settler');assert(!Memory.campaign.goal)
  index.spawns.push({spawnCreep:(body,id,opts)=>{locallySpawned=opts.memory}})
  const next=turn();assert.equal(locallySpawned.role,'settler');assert.notEqual(next?.memory.role,'envoy')
 }
})

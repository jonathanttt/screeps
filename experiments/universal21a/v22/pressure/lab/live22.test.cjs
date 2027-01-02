'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {release}=require('./live22.cjs')
const {modules,version}=release()
test('rebuild exact candidate with the old wartime and succession desks',()=>{
  const b=require('./base.cjs').compile()
  assert.deepEqual(release(),{version,modules})
  assert.match(modules.main,/const SHARD = 'shard3'/)
  assert.match(modules.main,/const HOME = 'E53N17'/)
  assert(modules.main.includes(version))
  for(const k of ['wartime','defense','u16scale','colony','planner'])assert.equal(modules[k],b.modules[k])
  assert.equal(modules.u18remote,require('./c7.cjs').release().modules.u18remote)
  assert.equal(modules.v22Director,require('node:fs').readFileSync(require.resolve('../../director.js'),'utf8').replaceAll('\r\n','\n'))
})
function scene(){
  const calls=[]
  const Game={time:1000,creeps:{},getObjectById:()=>({my:true})}
  const Memory={v13e:{outposts:{delivered:4200,rooms:{n:{seen:999,lastUnload:975,value:2000}}}},
    live22:{room:'home',tick:999,start:0,paid:4400,local:14500,busy:250,
      rows:[{tick:200,busy:0,local:0,paid:0,back:0}]}}
  const room={name:'home',energyAvailable:700,energyCapacityAvailable:700,
    controller:{level:6,progress:3000000,progressTotal:3645000},
    storage:{my:true,store:{energy:4700,O:0,getFreeCapacity:()=>980000}},
    find:id=>items[id],createConstructionSite:(p,t)=>{calls.push(t);return 0},
    getEventLog:()=>[{event:1,objectId:'ore',data:{targetId:'oxygen',amount:99999}}]}
  const items={sources:[{id:'s1'},{id:'s2'}],minerals:[{mineralType:'O',mineralAmount:49000}],structures:[],sites:[]}
  const sp={room}
  const status={defense:{},wartime:{}}
  const crew=[1,2].map(()=>({memory:{role:'m'},ticksToLive:1100}))
  const context={Game,Memory,RESOURCE_ENERGY:'energy',FIND_SOURCES:'sources',FIND_MINERALS:'minerals',
    EVENT_HARVEST:1,FIND_MY_STRUCTURES:'structures',FIND_MY_CONSTRUCTION_SITES:'sites',
    STRUCTURE_EXTRACTOR:'extractor',STRUCTURE_LAB:'lab',REACTIONS:{O:{L:'LO'}},
    WORK:'work',MOVE:'move',CARRY:'carry',OK:0}
  const mock=k=>k==='v22Director'?require('../../director.js'):{spawn:(sp,body)=>{calls.push(body);return 0}}
  const box={}
  new Function('module','require',...Object.keys(context),modules.live22)(box,mock,...Object.values(context))
  const run=()=>{box.exports.run(sp,crew,status);return status.v22}
  return {run,status,sp,crew,room,calls,Memory,items}
}
test('use earned surplus and never count oxygen as energy',()=>{
  const x=scene(),r=x.run()
  assert.equal(r.home,18.13)
  assert.deepEqual(x.calls,['extractor'])
  assert.equal(r.industry,'plan')
})
test('skip industry in danger, downgrade, missing miner, low cash, missing receipts or full quota',()=>{
  for(const alter of [
    x=>x.status.wartime.pause=true,x=>x.status.defense.threats=1,x=>x.status.defense.deficit=50,
    x=>x.room.controller.level=5,x=>x.crew.pop(),x=>x.status.sustain={reserve:600},
    x=>x.room.storage.store.energy=3000,x=>x.Memory.v13e.outposts.delivered=0,x=>x.room.storage.store.O=300,
    x=>x.room.energyAvailable=300,x=>x.room.find=id=>[]
  ]){
    const x=scene();alter(x);x.run();assert.deepEqual(x.calls,[])
  }
})
test('one mineral order only after other departments, no automatic reactions or trades',()=>{
  for(const blocked of [false,true]){
    const x=scene()
    x.items.structures.push({structureType:'extractor',pos:{isEqualTo:()=>true},isActive:()=>true})
    x.room.storage.store.L=10
    if(blocked)x.Memory.v13e.lastSpawn=1000
    const state=x.run()
    assert.deepEqual(state.products,['LO'])
    assert.equal(x.calls.length,blocked?0:1)
    if(!blocked)assert.equal(x.calls[0].length,9)
  }
})
test('site feeding must be reauthorized every tick',()=>{
  const x=scene()
  x.items.sites.push({structureType:'extractor'})
  assert.equal(x.run().industry,'build')
  assert.equal(x.Memory.live22.allowBuild,1000)
  assert(modules.infra.includes('allowBuild===Game.time-1'))
})

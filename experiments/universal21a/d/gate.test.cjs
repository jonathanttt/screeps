'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {match}=require('../c/match.cjs')
const policy=require('./policy.cjs')
const {install}=require('./gate.cjs')
const scenario=match(717435,0,'N')
const original=scenario.modules[scenario.candidate]
const modules=install({...original})
const room={name:'mine',find:t=>t===1?[{id:'foe'}]:[{id:'ore'}],getEventLog:()=>[]}
const log=(objectId='foe',targetId='ore',amount=4,event=3)=>({event,objectId,data:{targetId,amount}})
function evaluate(code,vars){
  const env={module:{},FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,EVENT_HARVEST:3,...vars}
  return new Function(...Object.keys(env),code+'\nreturn module.exports')(...Object.values(env))
}
function fixture(){
  const calls=[]
  const outposts={home:'base',target:room.name}
  const v={outposts}
  const Game={time:1000,rooms:{mine:{...room}}}
  const sp={room:{name:'base'}},plan={}
  const crew=[{memory:{role:'rc',returning:true,line:'a',arrived:100},store:{energy:30}},
    {memory:{role:'rm',line:'b'}}]
  const run=evaluate(modules.u18remote,{Game,Memory:{v13e:v},require:name=>({
    run:(s,p,c)=>{
      calls.push(name)
      assert.equal(s,sp)
      assert.equal(p,plan)
      assert.equal(c,crew)
      assert.equal(v.outposts,outposts)
      v.remoteStatus={}
    }
  })}).run
  const tick=(time,events=[])=>{
    Game.time=time
    Game.rooms.mine=events?{...room,getEventLog:()=>events}:undefined
    run(sp,plan,crew)
    return v.remoteStatus.gate
  }
  return {tick,calls,Game,v,crew}
}
test('G dispatches the untouched C and D source, leaving other modules untouched',()=>{
  for(const [name,code] of Object.entries(original))if(name!=='u18remote')assert.equal(modules[name],code)
  assert.equal(modules.gateRemoteC,original.u18remote)
  assert.equal(modules.gateRemoteD,policy.install({...original}).u18remote)
  assert.throws(()=>install({...modules}),/already installed/)
})
test('C only for scouts, unobserved rooms, mineral harvest, passing rivals or own mining',()=>{
  const {tick,calls,Game}=fixture()
  Game.rooms.other={...room,name:'other',getEventLog:()=>[log()]}
  assert.deepEqual(tick(1000,[log('own'),log('missing'),log('foe','mineral'),log('foe','ore',0),log('foe','ore',8,7)]),
    {active:false,reason:'clear',last:null,ticksLeft:0,room:null,harvest:0})
  assert.equal(tick(1001,null).active,false)
  assert.deepEqual(calls,['gateRemoteC','gateRemoteC'])
})
test('Actual rival harvesting renews D for 300 ticks without changing in-flight workers',()=>{
  const {tick,crew,calls}=fixture()
  const before=JSON.stringify(crew)
  assert.deepEqual(tick(1050,[log(),log('own'),log('foe','ore',2)]),
    {active:true,reason:'harvest',last:1050,ticksLeft:300,room:'mine',harvest:6})
  assert.equal(tick(1150,null).ticksLeft,200)
  assert.equal(tick(1200,[log()]).ticksLeft,300)
  assert.equal(tick(1499).reason,'hold')
  assert.equal(tick(1500).reason,'expired')
  assert.equal(tick(1501).reason,'clear')
  assert.deepEqual(calls,['gateRemoteD','gateRemoteD','gateRemoteD','gateRemoteD','gateRemoteC','gateRemoteC'])
  assert.equal(JSON.stringify(crew),before)
})
test('D can mine with a legacy zero CARRY worker and C accepts a D worker with cargo',()=>{
  for(const branch of ['gateRemoteD','gateRemoteC']){
    const source={id:'ore',energy:1500,ticksToRegeneration:210}
    const Game={getObjectById:()=>source}
    const {work}=evaluate(modules[branch]+'\nmodule.exports={work}',{
      require:()=>({}),Game,RESOURCE_ENERGY:'energy',WORK:'work',HARVEST_POWER:2,RoomPosition:class{}
    })
    const cap=branch==='gateRemoteC'?50:0
    const intents=[]
    const worker={room:{name:'mine'},memory:{role:'rm',target:'mine'},pos:{isEqualTo:()=>true},
      store:{energy:cap,getCapacity:()=>cap,getFreeCapacity:()=>0},getActiveBodyparts:()=>2,
      harvest:()=>intents.push('mine'),transfer:()=>intents.push('transfer')}
    const truck={memory:{role:'rc'},pos:{isNearTo:()=>true},store:{getFreeCapacity:()=>150}}
    work(worker,{room:{name:'home'}},[worker,truck],[],{source:{id:'ore',post:[2,5]}},{},null,null)
    assert.deepEqual(intents,cap?['transfer','mine']:['mine'])
  }
})

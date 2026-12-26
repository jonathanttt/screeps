'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {quote,install}=require('./risk.cjs')
const {match}=require('../e/match.cjs')
const e=match(717435,0,'E'),base=e.modules[e.candidate]
const modules=install({...base}),remote=modules.u18remote

const testUnit=(overrides={})=>quote({role:'rm',power:30,distance:3,eta:30,margin:1,
  closing:false,delay:0,enemy:0,weight:3,moves:2,cargo:10,free:40,hits:600,
  life:1200,cost:400,rate:6,returning:false,...overrides})

test('F modifies the remote safety branch only',()=>{
  assert.deepEqual(Object.keys(base).filter(k=>base[k]!==modules[k]),['u18remote'])
  const tail='function support('
  assert.equal(remote.slice(remote.indexOf(tail)),base.u18remote.slice(base.u18remote.indexOf(tail)))
  assert.doesNotThrow(()=>new Function(remote))
  assert.throws(()=>install({...modules}),/drift/)
})
test('extra ATTACK parts or low remaining health turns a profitable stop into an evacuation',()=>{
  const a=testUnit(),b=testUnit({power:120}),c=testUnit({hits:100})
  assert.equal(a.action,'work')
  assert(a.gain>a.loss)
  assert.equal(b.damage,4*a.damage)
  assert.equal(b.action,'evacuate')
  assert.equal(c.reason,'lethal')
  assert.equal(testUnit({moves:0,eta:null}).reason,'unknown')
})
test('slack, fatigue, enemy approach and loaded cargo change the risk quote',()=>{
  const distant=testUnit({distance:10,power:120})
  const approaching=testUnit({distance:10,power:120,closing:true,margin:-4})
  assert.equal(distant.action,'work')
  assert.equal(approaching.action,'evacuate')
  assert(testUnit({delay:3}).exposed>testUnit().exposed)
  assert(testUnit({enemy:3}).exposed<testUnit().exposed)
  assert.equal(testUnit({role:'rc',cargo:250,free:50}).action,'return')
  assert.equal(testUnit({role:'rc',cargo:5,free:145,life:37}).reason,'expiry')
  assert.equal(testUnit({role:'rc',cargo:120,free:30,returning:true,distance:20}).reason,'loaded')
})
function scenario(){
  const area={name:'out',find:()=>opponents},home={name:'home'},rooms={out:{}}
  const Memory={v13eStatus:{}},Game={rooms:{out:area},time:99}
  const vars={Memory,Game,E:'energy',ATTACK_POWER:30,HARVEST_POWER:2,BODYPART_COST:{work:100,carry:50,move:50},
    ATTACK:'attack',MOVE:'move',WORK:'work',CARRY:'carry',TOUGH:'tough',CLAIM:'claim',FIND_HOSTILE_CREEPS:1,
    forecast:()=>({weight:2,moves:2,margin:5,retreatEta:25})}
  const patrol=remote.slice(remote.indexOf('function patrol('),remote.indexOf('function review('))
  const code=remote.slice(remote.indexOf('function quote('),remote.indexOf('function support('))
  const monitor=new Function(...Object.keys(vars),patrol+code+'\nreturn monitor')(...Object.values(vars))
  const opponents=[{id:'foe',pos:{x:5,y:4},owner:{username:'other'},fatigue:0,
    getActiveBodyparts:()=>4,body:Array(4).fill({type:'attack',hits:100})}]
  function create(role,distance,cargo){
    return {room:area,pos:{getRangeTo:()=>distance,x:distance+5,y:4},
      getActiveBodyparts:()=>2,store:{energy:cargo,getFreeCapacity:()=>150-cargo},
      memory:{target:'out',role},ticksToLive:1000,fatigue:0,hits:600,
      body:[{type:'move'},{type:'work'},{type:'carry'}]}
  }
  const run=crew=>{
    Game.time++
    monitor({room:home},rooms,crew,'out',true,false)
    return Memory.v13eStatus.risk
  }
  return {run,create,opponents,home,Game,area}
}
test('simultaneous work, early return, individual withdrawal, home hold and reopening',()=>{
  const {run,create,opponents,home,Game,area}=scenario()
  const miner=create('rm',2,0),far=create('rm',22,0),car=create('rc',3,120),reserve=create('rc',1,0)
  reserve.room=home
  const status=run([miner,far,car,reserve])
  assert.equal(status.power,120)
  assert.deepEqual([status.work,status.returning,status.evacuate,status.hold],[1,1,1,1])
  assert.equal(miner.memory.cDuty,'evacuate')
  assert(!far.memory.withdrawn)
  assert.equal(car.memory.returning,true)
  assert(!car.memory.withdrawn)
  assert.equal(reserve.memory.cDuty,'park')
  miner.room=home
  delete Game.rooms.out
  assert.equal(run([miner,reserve]).resumed,0)
  Game.rooms.out=area;opponents.length=0
  assert.equal(run([miner,reserve]).resumed,2)
  assert(!miner.memory.withdrawn&&!reserve.memory.withdrawn)
})
test('two enemies keep the original hard stop and never take the single melee shortcut',()=>{
  const {run,create,opponents}=scenario()
  opponents.push({...opponents[0],id:'another'})
  const miner=create('rm',22,0)
  assert.equal(run([miner]).sample,null)
  assert.equal(miner.memory.cReason,'unknown')
  assert.equal(miner.memory.cDuty,'evacuate')
})

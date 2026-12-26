'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {match}=require('../c/match.cjs')
const {install}=require('./policy.cjs')
const scenario=match(717435,0,'N')
const modules=install({...scenario.modules[scenario.candidate]})

function fixture(){
  const src={id:'source',energy:1500,ticksToRegeneration:110}
  const Game={rooms:{},time:1000,getObjectById:id=>id===src.id?src:null}
  const vars={Game,require:()=>({}),module:{},WORK:'work',CARRY:'carry',MOVE:'move',CARRY_CAPACITY:50,
    HARVEST_POWER:2,FIND_HOSTILE_CREEPS:1,FIND_MY_STRUCTURES:2,RESOURCE_ENERGY:'energy',OK:0,
    RoomPosition:class {constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}}}
  const api=new Function(...Object.keys(vars),modules.u18remote+
    '\nreturn {ordersD,fleetPlan,selectLine,unload,work}')( ...Object.values(vars))
  return {...api,Game,src}
}
const source={id:'source',steps:40,cost:48,post:[8,12],second:[7,13]}
const info={path:['home','neighbor']}
const unit=(role,parts,age=1400,energy=0)=>({memory:{role,target:'neighbor'},ticksToLive:age,
  store:{energy},getActiveBodyparts:k=>parts[k]||0})
const line=(crew,ground=0)=>({source,crew,dock:{stats:{ground}}})

test('D changes the candidate remote only and inherits the recall and individual retreat checks',()=>{
  const before=scenario.modules[scenario.candidate]
  const changed=Object.keys(modules).filter(k=>modules[k]!==before[k])
  assert.deepEqual(changed,['u18remote'])
  assert.match(modules.u18remote,/monitor\(sp,rooms,units,target,open,recall\)/)
  assert.doesNotMatch(modules.u18remote,/717435|506978|673934|V10/)
  assert.throws(()=>install({...modules}))
})
test('Capacity discounts retiring trucks and responds to observed service time and backlog',()=>{
  const {fleetPlan,Game}=fixture()
  const crew=[unit('rm',{work:2}),unit('rc',{carry:3},500,100),unit('rc',{carry:3},60,50)]
  const base=fleetPlan(line(crew),info)
  assert.deepEqual([base.capacity,base.cargo,base.cycle,base.goal],[150,150,100,400])
  Game.rooms.neighbor={find:()=>[{pos:{inRangeTo:()=>true},getActiveBodyparts:()=>1}]}
  const busy=fleetPlan(line(crew,900),{...info,cycles:{source:220}})
  assert.equal(busy.contested,true)
  assert.equal(busy.cycle,160)
  assert.equal(busy.goal,640+150+45)
})
test('First miner carries energy at 300 and one missing truck beats an extra miner',()=>{
  const {fleetPlan,ordersD}=fixture()
  const l=line([])
  const plan=()=>({...l,d:fleetPlan(l,info)})
  assert.deepEqual(ordersD(300,[plan()],()=>3),['rm',['work','work','carry','move'],'source'])
  l.crew.push(unit('rm',{work:2}))
  assert.deepEqual(ordersD(300,[plan()],()=>3),['rc',['carry','carry','carry','move','move','move'],'source'])
  assert.equal(ordersD(300,[plan()],()=>0),undefined)
})
test('Holding period, switch toll and withdrawal are separate decisions',()=>{
  const {selectLine}=fixture()
  const active={name:'homeLine',score:3200,steps:40,rate:5,net:3000}
  const rich={name:'rich',score:6400,steps:40}
  const pick=(age,alt,recall=false)=>selectLine([active,alt],active.name,age,0,true,recall)
  assert.equal(pick(1399,rich).reason,'cooldown')
  assert.equal(pick(1500,{...rich,score:4800}).target,active.name)
  const redirected=pick(1500,rich)
  assert.equal(redirected.target,rich.name)
  assert.equal(redirected.toll,2185)
  assert.equal(redirected.gain,3200)
  assert.equal(pick(30,rich,true).target,null)
})
test('A full miner hands off without flooding the floor, then resumes mining when free',()=>{
  const {work}=fixture()
  const miner=unit('rm',{work:2},1500,50),truck=unit('rc',{carry:3})
  let transfers=0,harvests=0
  miner.room={name:'neighbor'}
  miner.pos={isEqualTo:()=>true}
  miner.transfer=()=>{transfers++}
  miner.harvest=()=>{harvests++}
  miner.store.getCapacity=()=>50
  miner.store.getFreeCapacity=()=>50-miner.store.energy
  truck.pos={isNearTo:()=>true}
  truck.store.getFreeCapacity=()=>150
  const tick=()=>work(miner,{room:{name:'home'}},[miner,truck],[],{source},{},null,null)
  tick()
  assert.deepEqual([transfers,harvests],[1,0])
  miner.store.energy=0
  tick()
  assert.deepEqual([transfers,harvests],[1,1])
})
test('Two unloading trucks cannot spend the same receiver capacity',()=>{
  const {unload}=fixture()
  unload.book={}
  const recipient=(id,space)=>({id,memory:{role:'u'},store:{getFreeCapacity:()=>space}})
  const sp={...recipient('spawn',200),room:{find:()=>[]}}
  const workers=[recipient('a',50),recipient('b',40)]
  const assigned=[]
  for(let i=0;i<2;i++){
    const truck=unit('rc',{carry:3},200,150)
    truck.pos={getRangeTo:o=>o===sp?4:1}
    truck.transfer=(o,e,n)=>{assigned.push([o.id,n]);return 0}
    unload(truck,sp,workers)
    assert.equal(truck.memory.arrived,150)
  }
  assert.deepEqual(assigned,[['a',50],['b',40]])
})

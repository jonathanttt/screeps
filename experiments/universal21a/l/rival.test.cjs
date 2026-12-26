'use strict'
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm')
const rival=require('./rival.cjs')

test('install changes only the chosen Block actor; every generated module still compiles',()=>{
  const b=require('../k/block.cjs')
  for(const [i,seed] of b.seeds.entries()){
    const r=b.match(seed,i,'Block'),m=r.modules[r.candidate]
    const before=r.modules.map(modules=>({...modules}))
    assert.equal(rival.install(m),m)
    assert.match(m.iCampaign,/require\('block'\)\(sp,homes,places,s,own\)/)
    assert.notEqual(m.block,before[r.candidate].block)
    for(const [k,slot] of r.modules.entries())for(const [name,src] of Object.entries(slot)){
      if(k!==r.candidate||name!=='block')assert.equal(src,before[k][name])
      new vm.Script(src)
    }
  }
  assert.throws(()=>rival.install({}))
})

function setup(){
  const bids=[],orders=[],actions=[],s={j:{},orders:[]}
  const home='W2N1',route='W2N2',side='W3N1'
  const Game={time:1000,rooms:{},map:{describeExits:()=>({1:route,7:side})}}
  const Memory={v13e:{},v13eStatus:{remote:{target:route}}}
  const room=(name,foes=[],controller={})=>Game.rooms[name]={name,find:()=>foes,controller}
  const local=room(home)
  const sp={room:local,spawnCreep(body,name,request){orders.push({body:[...body],name,memory:request.memory});return 0}}
  Object.assign(local,{energyCapacityAvailable:650,energyAvailable:650})
  const mod=rival.install({block:''})
  const sandbox=vm.createContext({Game,Memory,module:{exports:null},OK:0,
    RoomPosition:class{constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}},
    FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,WORK:'w',CARRY:'c',ATTACK:'a',RANGED_ATTACK:'r',MOVE:'m',
    PathFinder:{search:()=>({path:[{x:14,y:21}]})},
    require:key=>{assert.equal(key,'leanBank');return {bid:n=>bids.push(n)}}})
  vm.runInContext(mod.block,sandbox)
  function unit(r,x,parts,role,extra={}){
    const c={room:r,store:{energy:0},getActiveBodyparts:p=>parts[p]||0,
      hits:300,ticksToLive:650,
      pos:{x,y:20,getRangeTo:q=>Math.abs(q.pos.x-x),getDirectionTo:()=>7,findClosestByRange:()=>null},
      rangedAttack(t){actions.push(['shot',t]);return 0},
      move(d){actions.push(['step',d])},
      moveTo(t,o){actions.push(['move',t,o])}}
    if(role)c.memory={role,...extra}
    else Object.defineProperty(c,'memory',{get(){throw Error('enemy Memory must not be read')}})
    return c
  }
  const crew=[unit(local,20,{w:3},'m'),unit(local,22,{c:3},'c')]
  function run(){sandbox.module.exports(sp,[home,'W1N1','W3N3'],[route,side],s,crew)}
  return {run,room,Game,Memory,s,crew,sp,bids,orders,actions,unit,home,route,side}
}

test('a defended mining route takes precedence over an attractive raid, obeying real cash bids',()=>{
  const {run,room,s,sp,crew,unit,bids,orders,Memory,route,side}=setup()
  const r=room(route,[unit(null,11,{r:2})])
  crew.push(unit(r,12,{w:3},'rm',{remote:true}))
  room(side,[unit(null,15,{w:5,c:5})])
  sp.room.energyAvailable=300
  run()
  assert.deepEqual(bids,[600])
  assert.equal(orders.length,0)
  assert.equal(s.counter.mode,'defend')
  assert.equal(s.counter.priority,route)
  sp.room.energyAvailable=650
  run()
  const [{body,memory}]=orders
  assert.equal(memory.v21i,'escort')
  assert.equal(memory.block,true)
  assert.equal(body.filter(p=>p==='r').length,3)
  assert.equal(s.orders[0].target,route)
  assert.equal(s.orders[0].cost,600)
  assert.equal(Memory.v13e.lastSpawn,1000)
})

test('a visible unaffiliated economic unit attracts interdiction, not hidden or stale traffic',()=>{
  const {run,room,s,unit,orders,side,Game}=setup()
  room(side,[unit(null,14,{w:2})])
  run()
  assert.equal(orders[0].memory.v21i,'raid')
  assert.equal(orders[0].memory.target,side)
  assert.equal(s.orders[0].cost,400)
  delete Game.rooms[side]
  Game.time+=300
  run()
  assert.equal(orders[1].memory.v21i,'recon')
})

test('never select an owned or safe-mode room, even if trade and assault signals were fresh',()=>{
  const {run,room,unit,route,side,s,orders,Game}=setup()
  room(route,[unit(null,8,{a:3})])
  room(side,[unit(null,10,{w:5})])
  s.j.floor=true
  run()
  assert.equal(orders.length,0)
  Game.time++
  s.j.floor=false
  Game.rooms[route].controller.safeMode=900
  Game.rooms[side].controller.owner={}
  run()
  assert.equal(s.counter.mode,'wait')
  assert.equal(orders.length,0)
})

test('an existing interceptor retasks before requesting another and avoids occupied rooms in transit',()=>{
  const {run,room,crew,unit,route,side,s,orders,actions}=setup()
  const r=room(route,[unit(null,8,{a:1})])
  const other=room(side)
  crew.push(unit(r,12,{w:3},'rm',{remote:true}))
  const escort=unit(other,15,{r:2},'intercept',{block:true,target:side})
  crew.push(escort)
  run()
  assert.equal(s.counter.retasks,1)
  assert.equal(escort.memory.target,route)
  assert.equal(orders.filter(x=>x.memory.v21i==='escort').length,0)
  const [move,dest,options]=actions[0]
  assert.equal(move,'move')
  assert.equal(dest.roomName,route)
  const walls=[]
  options.costCallback('W1N1',{set:(x,y,n)=>walls.push(n)})
  assert.equal(walls.length,200)
  assert(walls.every(n=>n===255))
})

test('shoot nearest armed threat to miners, evade melee and pursue open ranged targets',()=>{
  const {run,room,unit,crew,route,s,actions}=setup()
  const melee=unit(null,11,{a:2}),economic=unit(null,12,{w:4})
  const r=room(route,[economic,melee])
  crew.push(unit(r,10,{r:2},'intercept',{block:true,target:route}))
  crew.push(unit(r,12,{c:6},'rc',{remote:true}))
  s.j.due='m'
  run()
  assert.equal(s.counter.shots,1)
  assert.equal(s.counter.protected,1)
  assert.equal(s.counter.retreats,1)
  assert.deepEqual(actions,[['shot',melee],['step',7]])
  const ranged=unit(null,15,{r:1})
  actions.length=0
  r.find=()=>[ranged]
  run()
  assert.equal(actions[0][1],ranged)
  assert.equal(s.counter.retreats,0)
})

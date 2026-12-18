'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const {prepare}=require('./plan.cjs')
const original=require('../../v14/plan.cjs').prepare(906579,'open','v14b')
const control=prepare(906579,'open','v14b')
const cap=prepare(906579,'open','cap')
const key=([x,y])=>y*50+x
const dist=([x,y],[a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))

test('same mirrored map, spawns, routes, costs and bot policies except for backlog',()=>{
  assert.deepEqual(control.world,cap.world)
  assert.deepEqual(control.players,cap.players)
  assert.deepEqual(control.stress,cap.stress)
  assert.deepEqual({...cap.world,terrain:original.world.terrain},original.world)
  for(const [i,room] of cap.stress.rooms.entries()){
    const p=cap.players[i],old=original.players[i],bot=cap.modules[i]
    assert.deepEqual({...p,terrain:old.terrain},old)
    assert.deepEqual(JSON.parse(bot.plan.slice('module.exports='.length)),p)
    assert.equal(p.terrain[0],cap.world.terrain[room.room])
    assert.deepEqual({...control.modules[i],plan:original.modules[i].plan},original.modules[i])
    assert.deepEqual({...bot,backlog:control.modules[i].backlog},control.modules[i])
    assert.notEqual(bot.backlog,control.modules[i].backlog)
    assert.equal(bot.backlog,cap.modules[0].backlog)
    const changed=p.terrain[0].split('').flatMap((v,k)=>v===old.terrain[0][k]?[]:[k])
    assert.equal(changed.length,16)
    assert.deepEqual(new Set(changed),new Set(room.walls.map(key)))
    assert(room.walls.every(xy=>dist(xy,p.spawn)>1))
    assert(room.gates.every(xy=>p.terrain[0][key(xy)]==='0'))
    for(const [j,x,y] of p.routes.flat()){
      assert.notEqual(p.terrain[j][key([x,y])],'1')
      assert(![...p.coords[j],p.controllers[j]].some(a=>dist(a,[x,y])===0))
    }
  }
  for(const [i,terrain] of original.world.terrain.entries()){
    if(i!==0&&i!==8)assert.equal(cap.world.terrain[i],terrain)
  }
  assert.throws(()=>prepare(269994,'open','v14b'))
  assert.throws(()=>prepare(906579,'center','v14b'))
  assert.throws(()=>prepare(906579,'open','v15'))
})

// Exclude fixed obstacles and the room rim. Verify the longer detour even
// when both gates are treated as walls. Actual creep traffic stays dynamic.
function reachable(p,closed){
  const blocked=new Set([...p.coords[0],p.controllers[0],p.spawn,...closed].map(key))
  const todo=[p.spawn],visited=new Set()
  for(const [x,y] of todo){
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
      const k=b*50+a
      if(a<=0||a>=49||b<=0||b>=49||blocked.has(k)||visited.has(k)||p.terrain[0][k]==='1')continue
      visited.add(k)
      todo.push([a,b])
    }
  }
  return todo.slice(1)
}
test('main mines, controller range and remote gate approaches stay reachable without either door',()=>{
  cap.players.forEach((p,i)=>{
    const {gates}=cap.stress.rooms[i]
    const open=reachable(p,[])
    assert(gates.every(pt=>open.some(tile=>dist(tile,pt)===0)))
    const rest=reachable(p,gates)
    for(const source of p.coords[0])assert(rest.some(pt=>dist(source,pt)===1))
    assert(rest.some(pt=>dist(p.controllers[0],pt)<=3))
    for(const j of [2,3]){
      const gate=p.fieldGates[j][0].slice(1,3)
      assert(rest.some(pt=>dist(pt,gate)===1))
    }
  })
})
function load(bot,Game={time:17},Memory={}){
  function resolve(name){
    assert(['scale','fleet','backlog'].includes(name))
    const module={exports:{}}
    vm.runInNewContext(bot[name],{Game,Memory,module,RESOURCE_ENERGY:'energy',require:resolve})
    return module.exports
  }
  return {scale:resolve('scale'),backlog:resolve('backlog'),Game}
}
const row={samples:232,queue:232,adjust:-6,trips:633,cycle:72,relief:18}
const line={i:0,j:0,delivery:30}
test('observed conflict lowers the requested goal and never raises a prior reduction',()=>{
  const memory={fleet14:{0:{...row}}}
  const {scale,Game}=load(cap.modules[0],{time:29000},memory)
  const controlGoal=load(control.modules[0],Game,{fleet14:{0:{...row}}}).scale.targetCarry(line,true)
  const base=load(require('../../v13/plan.cjs').prepare(906579,'open','v13range').modules[0]).scale.targetCarry(line,true)
  assert.equal(base,14)
  assert.equal(controlGoal,20)
  assert.equal(scale.targetCarry(line,true),9)
  assert.equal(scale.targetCarry(line,true),9)
  const m=memory.fleet14[0].cap15
  assert.deepEqual({...m},{first:29000,last:29000,ticks:1,base:14,regular:9,expanded:20,goal:9,queue:232,samples:232})
  Game.time++
  assert.equal(scale.targetCarry(line,true),9)
  assert.equal(m.ticks,2)
  assert.equal(m.last,29001)
  memory.fleet14[0].queue=0
  Game.time++
  assert.equal(scale.targetCarry(line,true),20)
  assert.equal(m.ticks,2)
})
test('only sustained, contradictory local requests are limited',()=>{
  const old=load(control.modules[0]).backlog,rule=load(cap.modules[0]).backlog
  for(const [changes,remote,regular] of [
    [{},true,9],[{relief:0},false,9],[{},false,16],
    [{samples:119,queue:119},false,9],[{samples:120,queue:35},false,9],
    [{samples:180,queue:0},false,14]
  ]){
    const state={...row,...changes},f={...line,j:Number(remote)}
    assert.equal(rule.goal(state,f,14,regular,10),old.goal(state,f,14,regular,10))
    assert.equal(state.cap15,undefined)
  }
  assert.equal(rule.goal({...row,samples:120,queue:36},line,14,14,10),14)
  assert.equal(rule.goal({...row,samples:120,queue:36},line,14,9,10),9)
  assert.equal(rule.goal({...row},line,36,36,10),36)
})

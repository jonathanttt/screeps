'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {prefer,watch,patch}=require('./end-leg.cjs')
test('last leg is only for live demand on a shorter trip when replacements are safe',()=>{
  Object.assign(globalThis,{Game:{time:630},Memory:{v13eStatus:{ok:true},v21i:{j:{}}},WORK:'w',RESOURCE_ENERGY:'energy'})
  const room={name:'A',controller:{level:3}},sp={room}
  const c={room,memory:{role:'rc'},store:{energy:200},pos:{getRangeTo:t=>t===sp?18:12}}
  const u={pos:{inRangeTo:()=>true},memory:{role:'u'},store:{energy:8,getFreeCapacity:()=>42},getActiveBodyparts:()=>2}
  assert(!prefer(c,sp,[]))
  assert(prefer(c,sp,[u]))
  assert.equal(Memory.endLeg.rc,1)
  Game.time++
  Memory.v21i.j.due=true
  assert(!prefer(c,sp,[u]))
  Memory.v21i.j.due=false
  Memory.v13eStatus.risk={power:1}
  assert(!prefer(c,sp,[u]))
  Memory.v13eStatus.risk=null
  c.pos.getRangeTo=t=>t===sp?17:12
  assert(!prefer(c,sp,[u]))
  c.pos.getRangeTo=t=>t===sp?18:12
  u.store.energy=16
  assert(!prefer(c,sp,[u]))
  u.store.energy=15
  c.memory.role='c'
  assert(prefer(c,sp,[u]))
  assert.deepEqual(Memory.endLeg,{first:630,c:1,rc:1})
})
test('turning back requires still carrying the original load',()=>{
 const measure=watch()
 const tr={type:'creep',name:'a',_id:'a',room:'A',x:24,y:6,body:[],store:{energy:120}}
 const all=[tr,{type:'spawn',room:'A',x:5,y:6},{type:'controller',room:'A',x:30,y:6}]
 const ctx={all,seat:0,owner:()=>0,C:{},logs:[],mem:[{creeps:{a:{role:'c'}}}]}
 const step=t=>measure({...ctx,t})
 step(0)
 tr.x=5
 assert.equal(step(1).turned,1)
 assert.equal(step(2).turned,1)
 tr.x=24
 step(3)
 tr.store.energy=45
 tr.x=5
 assert.equal(step(4).turned,1)
})
test('type-only snapshots count WORK before the action, including a final departure',()=>{
 const measure=watch()
 const ctrl={type:'controller',room:'A',x:30,y:6}
 const u={type:'creep',name:'u',_id:'u',room:'A',x:28,y:6,body:[{type:'work'},{type:'work'}],store:{}}
 const all=[{type:'spawn',room:'A',x:5,y:6},ctrl,u]
 const ctx={all,seat:0,owner:()=>0,C:{WORK:'work'},logs:[],mem:[{creeps:{u:{role:'u'}}}]}
 measure({...ctx,t:0})
 u.store.energy=10
 assert.equal(measure({...ctx,t:1}).dry,2)
 all.pop()
 const result=measure({...ctx,t:2})
 assert.equal(result.work,4)
 assert.equal(result.dry,2)
})
test('finish changes local and remote unloading in both phases',()=>{
 const {job,r}=require('./pursuit.cjs').build(4,'Charter')
 const m=patch(r.modules[job.seat])
 for(const k of ['u18adaptive','he_u18adaptive','u18remote','he_u18remote'])assert(m[k].includes("require('endLeg')"))
 assert.throws(()=>patch(m))
 const live=patch(r.modules[job.seat],true)
 const module={exports:null}
 new Function('module',live.endLeg)(module)
 const room={name:'north',controller:{level:4}},sp={room}
 const c={room,memory:{role:'c'},store:{energy:150},pos:{getRangeTo:t=>t===sp?23:10}}
 const u={pos:{inRangeTo:()=>true},memory:{role:'u'},store:{energy:0,getFreeCapacity:()=>50},getActiveBodyparts:()=>3}
 Object.assign(globalThis,{Game:{time:808},Memory:{v13eStatus:{tick:808,ok:false,wartime:{}}},WORK:'w',RESOURCE_ENERGY:'energy'})
 assert(!prefer(c,sp,[u]))
 assert(module.exports(c,sp,[u]))
 Memory.v13eStatus.wartime.blockRemote=true
 assert(!module.exports(c,sp,[u]))
 Memory.v13eStatus.wartime={}
 Game.time++
 assert(!module.exports(c,sp,[u]))
})

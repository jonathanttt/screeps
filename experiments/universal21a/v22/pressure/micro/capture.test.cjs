'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {create}=require('./capture.cjs')
const {home,north}=require('../lab/world.cjs')
const C={EVENT_ATTACK:1,EVENT_OBJECT_DESTROYED:2,EVENT_BUILD:4,EVENT_HARVEST:5,EVENT_HEAL:6,EVENT_REPAIR:7,
  EVENT_RESERVE_CONTROLLER:8,EVENT_UPGRADE_CONTROLLER:9,EVENT_EXIT:10,EVENT_TRANSFER:12,EVENT_ATTACK_TYPE_DISMANTLE:4}
const creep=(key,name,user='one')=>({_id:key,name,user,type:'creep',room:home,x:15,y:15,hits:200,
  hitsMax:200,store:{energy:25},storeCapacity:50,body:[{type:'move'},{type:'carry'}],ageTime:1000})
const tower={_id:'tower',type:'tower',x:2,y:3,user:'one',room:home,hits:3000,store:{energy:250}}
function start(){
  const data={frames:[]},capture=create(data,C,{id:'one'},{id:'two'})
  let prev=new Map(),tick=0
  return {data,step(objects,logs=[],orders){
    capture({tick:++tick},objects,prev,[JSON.stringify(logs),null],{unitOrders:orders,creeps:{car:{role:'c'}}})
    prev=new Map(objects.map(o=>[o._id,o]))
    return data.frames.at(-1)
  }}
}
test('distinguish unknown decisions, recorded decisions and observed movement',()=>{
  const {data,step}=start(),car=creep('a','car')
  assert.equal(step([car]).creeps[0][9],-1)
  const order={order:'flee',reason:'cargo',range:5,impact:2}
  const frame=step([{...car,room:north}],[],{car:order})
  assert.deepEqual(frame.creeps[0],[0,1,15,15,200,25,0,998,false,0])
  assert.deepEqual(frame.actions,[[0,'move',null,1]])
  assert.deepEqual(step([car],[],{car:order}).creeps[0][9],0)
  assert.deepEqual(data.orders,[order])
  assert.equal(step([car],[],{car:{...order,tick:1}}).creeps[0][9],-1)
  assert.deepEqual(data.terrain.map(x=>x.length),[2500,2500])
})
test('tower sources, structure lifetime and the last hit on a now dead hostile',()=>{
  const {data,step}=start()
  const breach=creep('b','breach','two')
  const f=step([tower,breach],[],{breach:{order:'work'}})
  assert.equal(f.creeps[0][9],-1)
  assert.deepEqual(f.towers,[[0,2,3,250,3000]])
  const g=step([tower],[
    {event:1,objectId:'tower',data:{targetId:'b',damage:450,attackType:2}},
    {event:2,objectId:'b',data:{type:'creep'}}
  ])
  assert.deepEqual(g.actions,[[-1,'attack',0,450],[0,'destroy',null,0]])
  const h=step([creep('second','breach','two')])
  assert.equal(h.creeps[0][0],1)
  assert.deepEqual(data.structures[0],[0,2,3,'tower',0,1,2])
  assert.equal(data.units[0].last,1)
  assert.equal(data.units[1].first,3)
  assert.equal(data.units[1].side,1)
})
test('count transfers and upgrades without guessing action amounts from cargo',()=>{
  const {step}=start()
  const frame=step([creep('a','car'),tower,{...tower,type:'controller',_id:'ctrl'}],[
    {event:12,objectId:'a',data:{targetId:'tower',amount:40}},
    {event:9,objectId:'a',data:{amount:5}},
  ])
  assert.deepEqual(frame.actions,[[0,'transfer',-1,40],[0,'upgrade',-2,5]])
  assert.equal(frame.work,true)
})

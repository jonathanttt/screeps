'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {plan}=require('./tactics.js')
global.FIND_HOSTILE_CREEPS=1
global.FIND_MY_STRUCTURES=2
const room=(name,enemies=[],towers=[],safeMode=0)=>({
  name,controller:{my:name==='home',safeMode},
  find:type=>type===1?enemies:towers
})
const unit=(id,x,parts=['move','carry'],energy=0,place='home')=>({
  id,name:id,hits:parts.length*100,pos:{x,y:10,roomName:place},fatigue:0,
  body:parts.map(type=>({type,hits:100})),store:{energy}
})
const foe=(id,x,parts=['ranged_attack','move'])=>({...unit(id,x,parts),my:false})
const tower=(id,energy=250)=>({id,pos:{x:10,y:10},structureType:'tower',store:{energy}})
function observe(c,h,s={},towers=[]){
  return plan([c],{home:room('home',h,towers)},s).byName[c.name]
}

test('distance screens each civilian in the same room, with independent outpost safety',()=>{
  const creeps=[unit('near',12),unit('far',33),unit('remote',12,undefined,0,'north')]
  const rooms={home:room('home',[foe('one',10)]),north:room('north')}
  const a=plan(creeps,rooms,{})
  assert.deepEqual(a.counts,{work:2,hold:0,flee:1,fight:0})
  assert.equal(a.byName.near.reason,'fire')
  assert.equal(a.byName.far.order,'work')
  assert.equal(a.byName.remote.order,'work')
  rooms.north=room('north',[foe('two',9)])
  rooms.home=room('home')
  const b=plan(Object.fromEntries(creeps.map(c=>[c.name,c])),rooms,{})
  assert.equal(b.byName.near.order,'work')
  assert.equal(b.byName.remote.order,'flee')
  assert.equal(b.byName.remote.target,'two')
  assert.equal(b.byName.remote.room,'north')
})

test('a loaded truck starts retreating sooner, but a retreating enemy gives it room',()=>{
  const empty=unit('empty',15),loaded=unit('loaded',15,undefined,50)
  assert.equal(observe(empty,[foe('one',10)]).order,'work')
  const state={},order=observe(loaded,[foe('one',10)],state)
  assert.equal(order.order,'flee')
  assert.equal(order.reason,'cargo')
  assert.equal(order.impact,2)
  assert.equal(order.cargo,50)
  assert.equal(observe(loaded,[foe('one',9)],state).order,'work')
})
test('closing is inferred from consecutive enemy movement only and an unseen enemy is forgotten',()=>{
  const c=unit('truck',15), state={}
  observe(c,[foe('same',9)],state)
  const danger=observe(c,[foe('same',10)],state)
  assert.equal(danger.reason,'closing')
  assert.equal(danger.closing,1)
  assert.equal(observe(c,[],state).order,'work')
  assert.deepEqual(state.last,{})
  assert.equal(observe(c,[foe('same',10)],state).order,'work')
  const stationary=foe('still',10)
  c.pos.x=16
  observe(c,[stationary],state)
  c.pos.x=15
  assert.equal(observe(c,[stationary],state).order,'work')
})
test('ignore inactive weapons, friendly scouts, allies, spawn queues and protected rooms',()=>{
  const h=foe('one',9),c=unit('miner',10)
  h.body[0].hits=0
  assert.equal(observe(c,[h,foe('scout',9,['move'])]).order,'work')
  h.body[0].hits=100
  h.owner={username:'ally'}
  assert.equal(observe(c,[h],{allies:['ally']}).order,'work')
  assert.equal(plan([c],{home:room('home',[h],[],2)},{}).byName.miner.order,'work')
  h.spawning=true
  assert.equal(observe(c,[h]).order,'work')
  h.spawning=false
  c.spawning=true
  assert.equal(observe(c,[h]).order,'work')
})
test('weapon range, remaining mobility and fatigue change the threat independently',()=>{
  const c=unit('miner',13)
  const h=foe('one',10,['move','attack'])
  assert.equal(observe(c,[h]).order,'work')
  h.pos.x=11
  assert.equal(observe(c,[h]).impact,1)
  h.fatigue=4
  assert.equal(observe(c,[h]).order,'work')
  h.pos.x=12
  assert.equal(observe(c,[h]).damage,30)
  c.fatigue=2
  assert.equal(observe(c,[h]).reason,'fatigue')
  c.body[0].hits=0
  assert.equal(observe(c,[h]).reason,'immobile')
})
test('only committed towers with enough ammunition can cover a later impact',()=>{
  const c=unit('truck',16,['move','carry','carry'],100)
  const h=foe('one',10)
  const shots=[{id:'t',targetId:'one',code:0}]
  const full=observe(c,[h],{shots},[tower('t')])
  assert.equal(full.order,'work')
  assert.equal(full.reason,'tower-cover')
  assert.equal(full.kill,1)
  for (const [records,energy] of [[shots,9],[[],250],[[{...shots[0],code:-6}],250],
    [[{...shots[0],targetId:'two'}],250]]) {
    const r=observe(c,[h],{shots:records},[tower('t',energy)])
    assert.equal(r.order,'flee')
    assert.equal(r.kill,null)
  }
  h.pos.x=13
  assert.equal(observe(c,[h],{shots},[tower('t')]).order,'flee')
})
test('incoming attacks accumulate, fighters shoot only within reach',()=>{
  const enemies=[foe('far',10),foe('near',12,['attack','move','attack'])]
  const a=observe(unit('civilian',13),enemies)
  assert.equal(a.target,'near')
  assert.equal(a.immediate,70)
  assert.equal(a.dangers.length,2)
  assert(a.dangers.every(o=>o.radius>=2))
  assert.equal(a.reach,1)
  assert.equal(observe(unit('soldier',13,['attack','move']),enemies).order,'fight')
  const injured=unit('injured',13,['ranged_attack','move'])
  injured.hits=50
  assert.equal(observe(injured,enemies).order,'flee')
})
test('do not spend the same tower volley on two enemies or ignore a healer',()=>{
  const c=unit('truck',16,['move','carry','carry'],100), h=foe('one',10)
  const h2=foe('two',11)
  assert.equal(observe(c,[h,h2],{},[tower('t')]).kill,null)
  const support=foe('support',11,Array(15).fill('heal'))
  const t=tower('t')
  t.pos.x=31
  assert.equal(observe(c,[h,support],{},[t]).kill,null)
})

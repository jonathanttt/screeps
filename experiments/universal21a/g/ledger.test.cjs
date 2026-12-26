'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const C=require('@screeps/common/lib/constants')
const {create}=require('./ledger.cjs')
const ledger=()=>create(['A','B'],[{room:0},{room:1}],o=>['a','b'].indexOf(o.user),C)
const structure=(type,energy,user='a')=>({_id:type,type,user,room:'A',store:{energy}})
const worker=(_id='worker',user='a')=>({...structure('creep',27,user),_id,hits:300,
  body:[{type:C.MOVE},{type:C.WORK},{type:C.CARRY}]})

test('stock counts each owned energy once, separately from assets, and excludes public salvage',()=>{
  const l=ledger()
  const objects=[structure('spawn',71),structure('extension',19),structure('tower',21),
    structure('storage',31),structure('link',41),worker(),structure('container',800),
    structure('tombstone',40),structure('ruin',200),{type:'energy',energy:3000},
    worker('opponent','b'),worker('neutral','npc')]
  const initial=structuredClone(objects)
  l.step(1,objects,['[]',null])
  const [a,b]=l.snapshot()
  assert.equal(a.liquid,71+19+21+31+41+27)
  assert.deepEqual([a.spawnEnergy,a.extensionEnergy,a.towerEnergy,a.storageEnergy,a.otherEnergy,a.creepEnergy],
    [71,19,21,31,41,27])
  assert.equal(a.builtValue,0)
  assert.equal(b.liquid,27)
  assert.deepEqual(objects,initial)
  a.liquid=42
  assert.notEqual(l.snapshot()[0].liquid,42)
  l.step(2,[structure('storage',58),{...worker(),store:{energy:0}}],[])
  assert.equal(l.snapshot()[0].liquid,58)
})

test('depreciation starts at activation, follows units across rooms and respects claim life and damage',()=>{
  const l=ledger(),w=worker(),c={...worker('reserver','b'),body:[{type:C.CLAIM},{type:C.MOVE}],hits:200}
  l.step(1,[{...w,spawning:true}],[])
  const [a]=l.snapshot()
  assert.deepEqual([a.creepValue,a.spawningValue,a.creepEnergy],[0,200,0])
  l.step(2,[w,c],[])
  assert.deepEqual(l.snapshot().map(p=>[p.creepValue,p.spawningValue]),[[200,0],[650,0]])
  for(let t=3;t<=302;t++)l.step(t,[{...w,room:'B',hits:150},c],[])
  assert.deepEqual(l.snapshot().map(p=>p.creepValue),[80,325])
  assert.throws(()=>l.step(304,[],[]),/consecutive/)
})

test('only completed assets count, retaining terrain cost and original sponsor until destroyed',()=>{
  const l=ledger()
  const site=(room,user,structureType,progressTotal)=>({
    room,x:10,y:20,type:'constructionSite',user,structureType,progressTotal,progress:100
  })
  const one=site('A','a','road',1500),two=site('B','b','road',300),bin=site('B','b','container',5000)
  const spawn=structure('spawn',10)
  l.step(1,[spawn,one,two,bin],[])
  assert.deepEqual(l.snapshot().map(p=>p.builtValue),[0,0])
  const finished=(s,_id)=>({_id,room:s.room,x:s.x,y:s.y,type:s.structureType})
  const keep=[spawn,finished(two,'dry'),{...finished(bin,'box'),store:{energy:900}},structure('tower',10),
    structure('extension',1),structure('storage',10)]
  l.step(2,[...keep,finished(one,'wet')],[])
  const [a,b]=l.snapshot()
  assert.deepEqual([a.roadValue,a.towerValue,a.extensionValue,a.storageValue],[1500,5000,3000,30000])
  assert.equal(a.builtValue,39500)
  assert.deepEqual([b.roadValue,b.otherBuilt,b.builtValue,b.liquid],[300,5000,5300,0])
  l.step(3,keep,[])
  assert.deepEqual(l.snapshot().map(p=>p.builtValue),[38000,5300])
})

test('damage is cumulative, replacement cost and cargo count only deaths hit that tick',()=>{
  const l=ledger(),w=worker(),other=worker('retiring','b')
  const attack=(targetId,damage)=>({event:C.EVENT_ATTACK,data:{targetId,damage}})
  const death=objectId=>({event:C.EVENT_OBJECT_DESTROYED,objectId,data:{type:'creep'}})
  l.step(1,[w,other],[])
  l.step(2,[w,other],[[attack('worker',30),attack('retiring',10)]])
  l.step(3,[],[JSON.stringify([death('worker'),attack('worker',270)]),
    [death('retiring'),death('npc'),attack('npc',300)]])
  l.step(4,[],[])
  assert.deepEqual(l.snapshot().map(p=>[p.damage,p.deaths,p.attackDeaths,p.lostCost,p.lostCargo]),
    [[300,1,1,200,27],[10,1,0,0,0]])
})

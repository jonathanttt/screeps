'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {apply,observe}=require('./unlock.cjs'),{audit}=require('./after.cjs')
test('Feed changes just the existing four-extension gate and preserves reservations',()=>{
  const {job,r}=require('./pursuit.cjs').build(3,'Guard')
  const old=r.modules[job.seat],changed=apply(old,'Feed')
  assert.equal(apply(old,'Wait2'),old)
  assert.deepEqual(changed,apply(old,'Feed2'))
  assert.deepEqual(Object.keys(changed).filter(k=>changed[k]!==old[k]),['dx'])
  const memory={v21i:{j:{}},v13eStatus:{decision:{mode:'reserve'}}}
  const mod={}
  new Function('module','Memory','Game','STRUCTURE_EXTENSION','RESOURCE_ENERGY',changed.dx)(
    mod,memory,{time:8001},'extension','energy')
  const room={energyCapacityAvailable:450,energyAvailable:288}
  const mason=state=>mod.exports.mason({memory:{role:'b'},pos:{isNearTo:()=>true},
    store:{energy:0,getFreeCapacity:()=>50}},{progressTotal:3000,structureType:'extension'},
    {room,store:{energy:188}},state)
  assert(mason({}))
  assert(!mason({hold:true}))
  memory.v21i.j.reserve=250
  assert(!mason({}))
  memory.v21i.j={due:'m'}
  assert(!mason({}))
  memory.v21i.j={}
  room.energyCapacityAvailable=500
  assert(!mason({}))
})
test('count actual Spawn withdrawals, paid builds and completion separately',()=>{
  const tick=observe('H',0,()=>0,{EVENT_TRANSFER:1,EVENT_BUILD:2,RESOURCE_ENERGY:'energy'})
  const base=[{_id:'b',type:'creep',name:'worker'},{_id:'s',type:'spawn'},
    ...Array.from({length:3},()=>({type:'extension'}))].map(o=>({...o,room:'H'}))
  const site={type:'constructionSite',room:'H',structureType:'extension',progress:2990,_id:'site'}
  const mem=[{dx:{tick:8001,builder:{near:true,level:450,original:'notFull',go:true}},creeps:{worker:{role:'b'}}}]
  assert.equal(tick(0,[...base,site],[],mem).unlocked,null)
  const transfer=objectId=>({event:1,objectId,data:{resourceType:'energy',amount:50,targetId:'b'}})
  const s=tick(1,[...base,site],[JSON.stringify([transfer('s'),transfer('truck')])],mem)
  assert.equal(s.earlyEnergy,50)
  assert.equal(s.pickups,1)
  const end=tick(2,[...base,{room:'H',type:'extension'}],[JSON.stringify([
    {event:2,objectId:'b',data:{targetId:'site',amount:10}}])],mem)
  assert.equal(end.extSpend,10)
  assert.equal(end.unlocked,2)
  assert.equal(end.allowed,1)
})
test('shield, actionable vision and same-tick deaths are distinct from attack events',()=>{
  const step=audit([{room:0},{room:1}],['A','B'],o=>o.user,{EVENT_ATTACK:1,EVENT_OBJECT_DESTROYED:2})
  const objects=[{type:'controller',user:1,room:'B',safeMode:20002},
    {type:'creep',name:'r',_id:'r',user:0,room:'B'},{type:'creep',_id:'d',user:1,room:'B'}]
  const mem=[{creeps:{r:{homeRaid:true}},homeRaid:{book:{B:{seen:20001,protected:true}}}},{}]
  step(0,objects,[],mem)
  step(1,objects,[],mem)
  mem[0].homeRaid.book.B={seen:20002,protected:false}
  const [a,b]=step(2,objects.slice(0,2),[null,JSON.stringify([
    {event:2,objectId:'d',data:{type:'creep'}},
    {event:1,objectId:'r',data:{targetId:'d',damage:10}}])],mem)
  assert.equal(b.shield,1)
  assert.equal(b.fatalContacts,1)
  assert.equal(a.damage,10)
  assert.deepEqual(a.open,['B'])
})

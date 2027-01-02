'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {lineup}=require('./after-build.cjs'),{audit}=require('./after.cjs')
test('all opponents can respond, only our added raid order changes, no overlap with Cut',()=>{
  const {job,r}=require('./pursuit.cjs').build(3,'Guard')
  const a=lineup(r.modules,job.seat,'Hold'),b=lineup(r.modules,job.seat,'Breach')
  for(const i of job.roles.slice(0,3)){
    assert.deepEqual(a[i],b[i])
    assert(a[i].homeRaid)
  }
  assert(!a[job.seat].homeRaid)
  for(const [i,m] of b.entries()){
    assert.equal(m.press,r.modules[i].press)
    assert(!/Memory\.press|memory\.press|press:true/.test(m.homeRaid))
    assert.match(m.homeRaid,/homeRaid:true/)
    assert.match(m.homeRaid,/safeMode/)
    assert.match(m.homeRaid,/lastSpawn===now/)
    assert.match(m.block,/reconIntel/)
  }
  assert.deepEqual(b,lineup(r.modules,job.seat,'Breach2'))
})
test('do not count neutral or third party skirmishes as home damage',()=>{
  const observe=audit([{room:0},{room:1}],['A','B','C'],o=>o.user,{EVENT_ATTACK:1,BODYPART_COST:{move:50}})
  const unit={user:0,type:'creep',_id:'u',room:'A',name:'raid',spawning:true,body:[{type:'move'}]}
  const target={user:1,type:'spawn',room:'B',_id:'s'}
  const memory=[{creeps:{raid:{homeRaid:true,target:'B'}}},{}]
  const shot=JSON.stringify([{event:1,objectId:'u',data:{targetId:'s',damage:10}}])
  observe(0,[target],[],memory)
  observe(1,[target,unit],[],memory)
  observe(2,[target,{...unit,room:'B',spawning:false}],[],memory)
  const [a,b]=observe(3,[target],[null,shot,shot],memory)
  assert.equal(a.entries,1)
  assert.equal(a.damage,10)
  assert.equal(a.orders.length,1)
  assert.equal(b.intruders,1)
  assert.equal(b.received,10)
})

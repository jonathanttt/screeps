'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {hard,choose,offer}=require('./frontier.js')
const {strategy,modes,signature}=require('./outpost.cjs')
const {compile}=require('./base.cjs')
const {target}=require('./surplus.cjs')
test('road sites alone do not turn the candidate into a no-go zone',()=>{
  assert(!hard([{structureType:'road'}],'road'))
  assert(hard([{structureType:'road'},{structureType:'tower'}],'road'))
  const base=compile().modules
  const ids=[]
  for(const mode of modes){
    const m=strategy(base,mode)
    ids.push(signature(m))
    const territory=m.territory
    for(const key of ['ctrl.reservation','FIND_HOSTILE_STRUCTURES','FIND_HOSTILE_CREEPS','FIND_HOSTILE_POWER_CREEPS'])assert(territory.includes(key))
    assert.equal(territory.includes("require('frontier').hard"),mode!=='C6')
    assert.equal(m.u18remote.includes('pilot.choose'),!['C6','Open'].includes(mode))
  }
  assert.equal(new Set(ids).size,modes.length)
})
test('fresh, profitable neighboring candidates only, with an incumbent lock',()=>{
  const now=100
  const a={name:'a',seen:100,near:true,cost:50,net:2200,pause:0,staffed:true}
  const b={...a,name:'b',net:3400}
  assert.equal(choose('main',null,[a,b],now),'b')
  assert.equal(choose('main','a',[a,b],now),'a')
  assert.equal(choose('a','a',[a,b],now),'b')
  assert.equal(choose(null,'a',[a,b],now),'a')
  assert.equal(choose('main','a',[{...a,blocked:true},b],now),'b')
  for(const change of [{near:false},{seen:19},{cost:66},{net:1799},{blocked:true},{pause:101}])
    assert.equal(choose('main',null,[{...a,...change}],now),null)
})
test('fund a pilot first, then expand only after a receipt',()=>{
  const x={fresh:true,stock:2400,cap:700,paid:0,back:0,miner:false,cars:0,age:40,cycle:78}
  assert.equal(offer(x).role,'rm')
  assert.equal(offer({...x,miner:true}).pairs,4)
  assert(!offer({...x,miner:true,cars:1,back:199}))
  assert.equal(offer({...x,miner:true,cars:1,back:200}).pairs,4)
  for(const patch of [{stock:1799},{threat:true},{reserve:300},{pending:true},{fresh:false},{paid:800}])
    assert(!offer({...x,...patch}))
})
test('additional reserve is earned once, capped and retained during a retreat',()=>{
  const s={secondary:'a',rooms:{a:{delivered:900,pilotPaid:1200}}}
  assert.equal(target(s,2800),2800)
  s.rooms.a.delivered=2100
  assert.equal(target(s,2800),3250)
  assert.equal(target(s,2800),3250)
  s.secondary=null
  assert.equal(target(s,2800),3250)
  s.secondary='a';s.rooms.a.delivered=6000
  assert.equal(target(s,2800),4400)
})

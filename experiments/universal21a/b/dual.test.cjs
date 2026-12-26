'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const {install,lines,choose}=require('./dual.cjs')
const policy=require('./policy.cjs')
Object.assign(globalThis,{WORK:'work',CARRY:'carry',MOVE:'move',CARRY_CAPACITY:50,HARVEST_POWER:2})
const local=role=>({m:3,c:2,u:1})[role]
const source={id:'P',steps:40,cost:40,post:[1,2],second:[2,2]}
const spare={id:'Q',steps:60,cost:65,post:[3,4],second:[4,4]}
const creep=(line,role,ttl=1200)=>({
  memory:{line,role},ticksToLive:ttl,getActiveBodyparts:p=>p===WORK?2:3
})
test('I patches C with line-aware orders, never takes a precomputed map',()=>{
  const c=policy.install(require('../build.cjs').compile('E53N17').modules,'C',null)
  const m=install(c)
  assert.doesNotThrow(()=>new Function(m.u18remote))
  assert.match(m.u18remote,/line:order\[2\]/)
  assert(!m.u18remote.includes('const prior='))
  assert.throws(()=>install(m),/hook drift/)
})
test('I starts two independent teams and observes home and spawn limits',()=>{
  const crew=[]
  const ask=(cap,workers=local)=>choose(cap,lines({source,spare},crew),workers)
  assert(!ask(300,()=>0))
  assert(!ask(299))
  for(const [id,role] of [['P','rm'],['P','rc'],['Q','rm'],['Q','rc'],['P','rm'],['Q','rm']]){
    const [job,body,line]=ask(300)
    assert.deepEqual([line,job],[id,role])
    assert.equal(body.reduce((sum,p)=>sum+(p===WORK?100:50),0),300)
    crew.push(creep(id,role))
  }
  assert(!ask(300,r=>r==='u'?0:local(r)))
  assert.deepEqual(ask(300),['rc',[CARRY,CARRY,CARRY,MOVE,MOVE,MOVE],'Q'])
  assert.deepEqual(choose(350,lines({source},[]),local),['rm',[WORK,WORK,CARRY,MOVE,MOVE],'P'])
})
test('I keeps source identities across reordered surveys and stages successors',()=>{
  const first=creep('P','rm',10),second=creep('P','rm',600),third=creep('P','rm')
  const truck=creep('Q','rc')
  const fleet=lines({source:spare,spare:source},[truck,third,second,first])
  assert.deepEqual(fleet[0].crew,[truck])
  assert.deepEqual(fleet[1].crew,[third,second,first])
  assert.deepEqual([first.memory.slot,second.memory.slot,third.memory.slot],[0,1,2])
  lines({source},[truck,third,second])
  assert.equal(truck.memory.line,'P')
  assert.deepEqual([second.memory.slot,third.memory.slot],[0,1])
})
test('one seated source does not order a second miner, stale route without team is skipped',()=>{
  const single={...source,second:null}
  assert.equal(choose(300,lines({source:single},[creep('P','rm'),creep('P','rc')]),local)[0],'rc')
  assert(!choose(300,lines({source:{...single,cost:170,steps:120}},[]),local))
})
